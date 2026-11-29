// The workbench's windows: each tool (Files, Editor, Terminal, Turtle, Step,
// Packages, Help) is a window on the desktop that can be moved (by its title
// bar), resized (by its edges), maximized (double-click the title, or drag it
// to the top edge), snapped to a half (drag it to the left or right edge) and
// hidden. The taskbar shows them all. Positions are kept as fractions of the
// desktop, so a different screen size keeps the arrangement. On a narrow
// screen every window fills the desktop, and the taskbar switches between them.

export interface Rect { x: number; y: number; w: number; h: number } // fractions of the desktop
interface Win { id: string; title: string; el: HTMLElement; head: HTMLElement; btn: HTMLButtonElement; rect: Rect; def: Rect; open: boolean; defOpen: boolean; max: boolean; z: number }
interface Saved { r: Rect; o: boolean; m: boolean; z: number }

const KEY = "pyide:windows";
const MIN_W = 220, MIN_H = 120, SNAP = 12;
const narrow = matchMedia("(max-width: 760px)");

export class WindowManager {
	private wins = new Map<string, Win>();
	private z = 1;
	private saved: Record<string, Saved> = JSON.parse(localStorage.getItem(KEY) ?? "{}");
	private ghost: HTMLElement;
	/** Windows opened, hidden or focused (the taskbar follows). */
	onChange: () => void = () => {};

	constructor(private desk: HTMLElement, private bar: HTMLElement) {
		this.ghost = document.createElement("div");
		this.ghost.className = "snap-ghost";
		this.ghost.hidden = true;
		desk.append(this.ghost);
		narrow.addEventListener("change", () => this.layoutAll());
		// A press anywhere in a window raises it.
		desk.addEventListener("pointerdown", (e) => {
			const el = (e.target as HTMLElement).closest<HTMLElement>(".win");
			if (el) this.focus(el.dataset.win!);
		}, { capture: true });
	}

	add(id: string, title: string, body: HTMLElement, def: Rect, opts: { open?: boolean; tools?: HTMLElement; icon?: string } = {}) {
		const el = document.createElement("section");
		el.className = "win";
		el.dataset.win = id;
		el.setAttribute("aria-label", title);
		el.innerHTML = `<header class="win-head"><span class="win-ico">${opts.icon ?? ""}</span><span class="win-title">${title}</span><span class="win-tools"></span>
			<button class="win-b" data-a="max" title="Maximize (or double-click the title)"><svg width="11" height="11" viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button>
			<button class="win-b" data-a="hide" title="Hide (the taskbar brings it back)"><svg width="11" height="11" viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></header>
			<div class="win-body"></div>
			${["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((d) => `<div class="rz ${d}" data-rz="${d}"></div>`).join("")}`;
		const head = el.querySelector<HTMLElement>(".win-head")!;
		if (opts.tools) head.querySelector(".win-tools")!.append(opts.tools);
		el.querySelector(".win-body")!.append(body);
		this.desk.append(el);

		const btn = document.createElement("button");
		btn.className = "task";
		btn.innerHTML = `${opts.icon ?? ""}<span>${title}</span>`;
		btn.onclick = () => this.taskClick(id);
		this.bar.append(btn);

		const s = this.saved[id];
		const w: Win = { id, title, el, head, btn, def, defOpen: opts.open ?? true, rect: s?.r ?? { ...def }, open: s?.o ?? opts.open ?? true, max: s?.m ?? false, z: s?.z ?? this.z++ };
		this.z = Math.max(this.z, w.z + 1);
		this.wins.set(id, w);

		head.querySelector<HTMLElement>('[data-a="max"]')!.onclick = () => this.setMax(id, !w.max);
		head.querySelector<HTMLElement>('[data-a="hide"]')!.onclick = () => this.hide(id);
		head.addEventListener("dblclick", (e) => { if (!(e.target as HTMLElement).closest("button, input, label")) this.setMax(id, !w.max); });
		head.addEventListener("pointerdown", (e) => this.dragMove(w, e));
		el.querySelectorAll<HTMLElement>("[data-rz]").forEach((h) => h.addEventListener("pointerdown", (e) => this.dragResize(w, e, h.dataset.rz!)));
		this.layout(w);
		this.onChange();
	}

	/** Open (or bring back) a window, on top. */
	show(id: string) {
		const w = this.wins.get(id);
		if (!w) return;
		w.open = true;
		this.layout(w);
		this.focus(id);
	}
	hide(id: string) {
		const w = this.wins.get(id);
		if (!w) return;
		w.open = false;
		this.layout(w);
		this.save();
		this.onChange();
	}
	isOpen(id: string) { return !!this.wins.get(id)?.open; }
	focus(id: string) {
		const w = this.wins.get(id);
		if (!w) return;
		if (w.z !== this.z - 1) w.z = this.z++;
		this.layout(w);
		this.save();
		this.onChange();
	}
	/** The window on top. */
	top(): string | null {
		let best: Win | null = null;
		for (const w of this.wins.values()) if (w.open && (!best || w.z > best.z)) best = w;
		return best?.id ?? null;
	}
	/** Back to the starting arrangement. */
	arrange() {
		for (const w of this.wins.values()) { w.rect = { ...w.def }; w.max = false; w.open = w.defOpen || w.open; this.layout(w); }
		this.save();
		this.onChange();
	}
	/** The open windows, as page rects (for placing program windows where there's room). */
	rects() { return [...this.wins.values()].filter((w) => w.open).map((w) => w.el.getBoundingClientRect()); }

	private taskClick(id: string) {
		const w = this.wins.get(id)!;
		if (w.open && this.top() === id && !narrow.matches) this.hide(id);
		else this.show(id);
	}

	private setMax(id: string, max: boolean) {
		const w = this.wins.get(id)!;
		w.max = max;
		this.layout(w);
		this.focus(id);
	}

	private layoutAll() { for (const w of this.wins.values()) this.layout(w); }

	private layout(w: Win) {
		const full = w.max || narrow.matches;
		const r = full ? { x: 0, y: 0, w: 1, h: 1 } : w.rect;
		Object.assign(w.el.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, zIndex: String(w.z) });
		w.el.hidden = !w.open;
		w.el.classList.toggle("max", full);
		w.btn.classList.toggle("open", w.open);
		w.btn.classList.toggle("top", w.open && this.top() === w.id);
		for (const o of this.wins.values()) o.btn.classList.toggle("top", o.open && this.top() === o.id);
	}

	private save() {
		const out: Record<string, Saved> = {};
		for (const w of this.wins.values()) out[w.id] = { r: w.rect, o: w.open, m: w.max, z: w.z };
		localStorage.setItem(KEY, JSON.stringify(out));
	}

	private track(e: PointerEvent, target: HTMLElement, move: (dx: number, dy: number, ev: PointerEvent) => void, done: (ev: PointerEvent) => void) {
		e.preventDefault();
		target.setPointerCapture(e.pointerId);
		document.body.classList.add("dragging-win");
		const x0 = e.clientX, y0 = e.clientY;
		const mv = (ev: PointerEvent) => move(ev.clientX - x0, ev.clientY - y0, ev);
		const up = (ev: PointerEvent) => {
			target.removeEventListener("pointermove", mv);
			target.removeEventListener("pointerup", up);
			target.removeEventListener("pointercancel", up);
			document.body.classList.remove("dragging-win");
			done(ev);
			this.save();
		};
		target.addEventListener("pointermove", mv);
		target.addEventListener("pointerup", up);
		target.addEventListener("pointercancel", up);
	}

	private dragMove(w: Win, e: PointerEvent) {
		if (e.button !== 0 || (e.target as HTMLElement).closest("button, input, label, select") || narrow.matches) return;
		const D = this.desk.getBoundingClientRect();
		let start = { ...w.rect };
		let snap: Rect | null = null;
		let moved = false;
		this.track(e, w.head, (dx, dy, ev) => {
			if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
			if (!moved && w.max) {
				// Dragging a maximized window: it comes back to its size, under the pointer.
				w.max = false;
				const px = (ev.clientX - D.left) / D.width;
				start = { ...w.rect, x: px - w.rect.w / 2, y: 0 };
			}
			moved = true;
			w.rect = this.clamp({ ...start, x: start.x + dx / D.width, y: start.y + dy / D.height });
			this.layout(w);
			const px = ev.clientX - D.left, py = ev.clientY - D.top;
			snap = py < SNAP ? { x: 0, y: 0, w: 1, h: 1 } : px < SNAP ? { x: 0, y: 0, w: 0.5, h: 1 } : px > D.width - SNAP ? { x: 0.5, y: 0, w: 0.5, h: 1 } : null;
			this.ghost.hidden = !snap;
			if (snap) Object.assign(this.ghost.style, { left: `${snap.x * 100}%`, top: `${snap.y * 100}%`, width: `${snap.w * 100}%`, height: `${snap.h * 100}%` });
		}, () => {
			this.ghost.hidden = true;
			if (!snap) return;
			if (snap.w === 1) { w.rect = start; w.max = true; } else w.rect = snap;
			this.layout(w);
		});
	}

	private dragResize(w: Win, e: PointerEvent, dir: string) {
		if (e.button !== 0 || w.max || narrow.matches) return;
		e.stopPropagation();
		const D = this.desk.getBoundingClientRect();
		const s = { ...w.rect };
		const mw = MIN_W / D.width, mh = MIN_H / D.height;
		this.track(e, e.target as HTMLElement, (dx, dy) => {
			const fx = dx / D.width, fy = dy / D.height;
			const r = { ...s };
			if (dir.includes("e")) r.w = Math.max(mw, Math.min(1 - s.x, s.w + fx));
			if (dir.includes("s")) r.h = Math.max(mh, Math.min(1 - s.y, s.h + fy));
			if (dir.includes("w")) { const x = Math.max(0, Math.min(s.x + s.w - mw, s.x + fx)); r.w = s.w + (s.x - x); r.x = x; }
			if (dir.includes("n")) { const y = Math.max(0, Math.min(s.y + s.h - mh, s.y + fy)); r.h = s.h + (s.y - y); r.y = y; }
			w.rect = r;
			this.layout(w);
		}, () => {});
	}

	/** Keep the title bar on the desktop. */
	private clamp(r: Rect): Rect {
		const D = this.desk.getBoundingClientRect();
		const head = 34 / D.height;
		return { ...r, x: Math.min(1 - 80 / D.width, Math.max(80 / D.width - r.w, r.x)), y: Math.min(1 - head, Math.max(0, r.y)) };
	}
}
