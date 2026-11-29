// Program windows: tkinter programs (and Python's own turtle, when a program
// needs Tk) open real windows. They're X11 windows in the VM, drawn by Xwayland
// and shown here by wland: the relay (guest/ide-desktop.sh) talks to this page
// over vsock, and pixels are read straight from guest memory (kwshm).
// They float over the workbench's windows, in a layer as big as the whole
// desk (it lets presses through, except on the windows themselves), and each
// gets a button in the taskbar.
import type { KernelHandle, Pty, ShmFile } from "unkernel";
import { createStreamLink, createWland, type Wland } from "wland/client";

export const WL_PORT = 7000;

export class Desktop {
	private wl?: Wland;
	private relay?: Pty;
	private known = new Set<string>();
	/** A program window opened. */
	onOpen: () => void = () => {};

	constructor(private layer: HTMLElement, private bar: HTMLElement) {}

	async attach(vm: KernelHandle) {
		const shm = vm.shm!;
		this.wl = await createWland({
			container: this.layer,
			link: createStreamLink(vm.vsock!.listen(WL_PORT)),
			dnd: false,
			buffers: {
				open: (h) => shm.openId((h as { id: number }).id),
				read: async (f: ShmFile, offset, dst) => { dst.set(f.inPlace ? f.readSync(offset, dst.length) : await f.read(offset, dst.length)); },
				view: (f: ShmFile, offset, length) => (f.inPlace ? f.views(offset, length) : null),
				close: (f: ShmFile) => { void f.close(); },
			},
			onWindowsChange: () => this.changed(),
		});
		void this.startRelay(vm);
	}

	private async startRelay(vm: KernelHandle) {
		for (;;) {
			this.relay = await vm.spawn("sh", ["-c", "exec ide-desktop > /tmp/ide-desktop.log 2>&1"], { env: { IDE_WL_PORT: String(WL_PORT) } }).catch(() => undefined);
			if (!this.relay) return;
			await this.relay.ended.catch(() => {});
			await new Promise((r) => setTimeout(r, 1000)); // it stopped (it shouldn't): start it again
		}
	}

	private element(key: string) { return this.layer.querySelector<HTMLElement>(`[data-wland-window="${key}"]`); }

	private changed() {
		const wins = this.wl?.windows() ?? [];
		for (const w of wins) {
			if (this.known.has(w.key)) continue;
			this.known.add(w.key);
			this.place(w.key);
			this.onOpen();
		}
		const live = new Set(wins.map((w) => w.key));
		for (const k of [...this.known]) if (!live.has(k)) this.known.delete(k);
		this.bar.replaceChildren(...wins.map((w) => {
			const b = document.createElement("button");
			b.className = "task prog" + (w.minimized ? "" : " open") + (w.focused && !w.minimized ? " top" : "");
			b.title = "Your program's window: click to show or hide it";
			b.innerHTML = `<svg width="13" height="13" viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="13" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 5.5h13" stroke="currentColor" stroke-width="1.4"/></svg><span></span>`;
			b.querySelector("span")!.textContent = w.title || "Program";
			b.onclick = () => { if (w.minimized) w.restore(); else if (w.focused) w.minimize(); else w.raise(); };
			return b;
		}));
	}

	/** A new window: in the middle of the desk, once it has its size. */
	private place(key: string, tries = 0) {
		const el = this.element(key);
		const W = this.layer.clientWidth, H = this.layer.clientHeight;
		if (!el || !el.offsetWidth) { if (tries < 30) setTimeout(() => this.place(key, tries + 1), 50); return; }
		const x = Math.max(0, Math.round((W - el.offsetWidth) / 2));
		const y = Math.max(0, Math.round((H - el.offsetHeight) / 3));
		el.style.left = `${x}px`;
		el.style.top = `${y}px`;
		const m = /^c(\d+)s(\d+)$/.exec(key);
		if (m) this.wl!.engine.setWindowPosition(Number(m[1]), Number(m[2]), x, y);
	}

	get count() { return this.wl?.windows().length ?? 0; }
}
