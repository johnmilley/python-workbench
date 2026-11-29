// The Windows panel: tkinter programs (and Python's own turtle, when a program
// needs Tk) open real windows. They're X11 windows in the VM, drawn by Xwayland
// and shown here by wland: the relay (guest/ide-desktop.sh) talks to this page
// over vsock, and pixels are read straight from guest memory (kwshm).
import type { KernelHandle, Pty, ShmFile } from "unkernel";
import { createStreamLink, createWland, type Wland } from "wland/client";

export const WL_PORT = 7000;

export class Desktop {
	readonly el: HTMLElement;
	private box: HTMLElement;
	private wl?: Wland;
	private relay?: Pty;
	private known = new Set<string>();
	/** A window opened (the page shows the panel). */
	onOpen: () => void = () => {};
	/** The number of open windows changed. */
	onCount: (n: number) => void = () => {};

	constructor() {
		this.el = document.createElement("div");
		this.el.className = "desktop";
		this.el.innerHTML = `<div class="panel-empty"><p><b>Windows</b></p><p>When a program uses <code>tkinter</code>, its windows open here.</p><p class="small">Drag a window by its title bar. Turtle programs draw in the Turtle tab, unless they use tkinter or keys and clicks (<code>onkey</code>, <code>onclick</code>…): then they get a real window here.</p></div>`;
		this.box = document.createElement("div");
		this.box.className = "desk";
		this.el.append(this.box);
	}

	async attach(vm: KernelHandle) {
		const shm = vm.shm!;
		this.wl = await createWland({
			container: this.box,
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

	private changed() {
		const wins = this.wl?.windows() ?? [];
		this.el.classList.toggle("has-windows", wins.length > 0);
		this.onCount(wins.length);
		for (const w of wins) {
			if (this.known.has(w.key)) continue;
			this.known.add(w.key);
			this.onOpen();
		}
		const live = new Set(wins.map((w) => w.key));
		for (const k of [...this.known]) if (!live.has(k)) this.known.delete(k);
	}

	/** The room the open windows need: their right and bottom edges in the panel (0 while hidden). */
	extent() {
		const box = this.box.getBoundingClientRect();
		let w = 0, h = 0;
		for (const el of this.box.querySelectorAll<HTMLElement>("[data-wland-window]")) {
			const r = el.getBoundingClientRect();
			w = Math.max(w, r.right - box.left); h = Math.max(h, r.bottom - box.top);
		}
		return { width: w, height: h };
	}

	/** Close every window (a new Run starts with none). */
	closeAll() { for (const w of this.wl?.windows() ?? []) w.close(); }
	get count() { return this.wl?.windows().length ?? 0; }
}
