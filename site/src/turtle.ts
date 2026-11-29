// The Turtle panel: draws what guest/turtle.py sends (one JSON command per line
// over vsock), animated at each turtle's speed. World coordinates: (0, 0) in the
// middle, y up, like Python's turtle.

type Op = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Item =
	| { k: "line"; id: number; x0: number; y0: number; x1: number; y1: number; color: string; w: number }
	| { k: "fill"; id: number; pts: number[][]; color: string }
	| { k: "dot"; x: number; y: number; size: number; color: string }
	| { k: "text"; x: number; y: number; text: string; align: string; font: [string, number, string]; color: string }
	| { k: "stamp"; id: number; x: number; y: number; h: number; shape: string; pen: string; fill: string };
interface T { x: number; y: number; h: number; v: boolean; shape: string; pen: string; fill: string; fillStart?: number }

const PX_PER_S = [Infinity, 50, 90, 140, 200, 260, 340, 450, 600, 800, 1100];

export class TurtleCanvas {
	readonly el: HTMLElement;
	private canvas: HTMLCanvasElement;
	private ctx: CanvasRenderingContext2D;
	private items: Item[] = [];
	private turtles = new Map<number, T>();
	private queue: Op[] = [];
	private anim: { op: Op; t0: number; dur: number; from: T } | null = null;
	private world = { w: 600, h: 600 };
	private bg = "#ffffff";
	private instant = false;
	private tracer = 1;
	private raf = 0;
	/** The first command of a program arrived (to show the panel). */
	onStart = () => {};

	constructor() {
		this.el = document.createElement("div");
		this.el.className = "turtle";
		this.canvas = document.createElement("canvas");
		this.ctx = this.canvas.getContext("2d")!;
		const empty = document.createElement("div");
		empty.className = "panel-empty";
		empty.innerHTML = `<p><b>Turtle graphics</b></p><p>Programs that <code>import turtle</code> draw here.</p>`;
		this.el.append(this.canvas, empty);
		new ResizeObserver(() => this.draw()).observe(this.el);
	}

	setInstant(on: boolean) { this.instant = on; }

	/** Take commands from one program's connection. */
	async serve(readable: ReadableStream<Uint8Array>) {
		const reader = readable.pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>).getReader();
		let buf = "";
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			buf += value;
			let i;
			while ((i = buf.indexOf("\n")) >= 0) {
				const line = buf.slice(0, i);
				buf = buf.slice(i + 1);
				try { this.push(JSON.parse(line)); } catch { /* a bad line */ }
			}
		}
	}

	private push(op: Op) {
		if (op.op === "reset") { this.reset(); this.onStart(); return; }
		this.queue.push(op);
		if (!this.raf) this.raf = requestAnimationFrame((t) => this.tick(t));
	}

	reset() {
		this.items = [];
		this.turtles.clear();
		this.queue = [];
		this.anim = null;
		this.world = { w: 600, h: 600 };
		this.bg = "#ffffff";
		this.tracer = 1;
		this.el.classList.add("has-drawing");
		this.draw();
	}

	clear() { this.reset(); this.el.classList.remove("has-drawing"); }

	png(): string { return this.canvas.toDataURL("image/png"); }

	private turtle(id: number): T {
		let t = this.turtles.get(id);
		if (!t) { t = { x: 0, y: 0, h: 0, v: true, shape: "classic", pen: "black", fill: "black" }; this.turtles.set(id, t); }
		return t;
	}

	private duration(op: Op, t: T): number {
		if (this.instant || this.tracer === 0) return 0;
		const speed = op.speed ?? 3;
		if (!speed) return 0;
		if (op.op === "line" || op.op === "move") return (Math.hypot(op.x1 ?? op.x - t.x, op.y1 ?? op.y - t.y) / PX_PER_S[speed]) * 1000;
		if (op.op === "turn") { const d = Math.abs(((op.h - t.h + 540) % 360) - 180); return (d / (PX_PER_S[speed] * 2.5)) * 1000; }
		return 0;
	}

	private tick(now: number) {
		this.raf = 0;
		let budget = 2000; // commands per frame at most (instant drawing of big pictures)
		while (budget-- > 0) {
			if (this.anim) {
				const p = this.anim.dur ? Math.min(1, (now - this.anim.t0) / this.anim.dur) : 1;
				if (p < 1) break;
				this.finish(this.anim.op);
				this.anim = null;
			}
			const op = this.queue.shift();
			if (!op) break;
			const t = op.id !== undefined ? this.turtle(op.id) : undefined;
			const dur = t && (op.op === "line" || op.op === "move" || op.op === "turn") ? this.duration(op, t) : 0;
			if (dur > 0) { this.anim = { op, t0: now, dur, from: { ...t! } }; break; }
			this.finish(op);
		}
		this.draw(now);
		if (this.anim || this.queue.length) this.raf = requestAnimationFrame((t) => this.tick(t));
	}

	/** Apply a command's result. */
	private finish(op: Op) {
		const t = op.id !== undefined ? this.turtle(op.id) : undefined;
		switch (op.op) {
			case "turtle": Object.assign(t!, { x: op.x, y: op.y, h: op.h, v: op.v, shape: op.shape, pen: op.pen, fill: op.fill }); break;
			case "line": this.items.push({ k: "line", id: op.id, x0: op.x0, y0: op.y0, x1: op.x1, y1: op.y1, color: op.color, w: op.w }); t!.x = op.x1; t!.y = op.y1; break;
			case "move": t!.x = op.x; t!.y = op.y; break;
			case "turn": t!.h = op.h; break;
			case "begin_fill": t!.fillStart = this.items.length; break;
			case "end_fill": this.items.splice(t!.fillStart ?? this.items.length, 0, { k: "fill", id: op.id, pts: op.points, color: op.color }); t!.fillStart = undefined; break;
			case "dot": this.items.push({ k: "dot", x: op.x, y: op.y, size: op.size, color: op.color }); break;
			case "write": this.items.push({ k: "text", x: op.x, y: op.y, text: op.text, align: op.align, font: op.font, color: op.color }); break;
			case "stamp": this.items.push({ k: "stamp", id: op.id, x: op.x, y: op.y, h: op.h, shape: op.shape, pen: op.pen, fill: op.fill }); break;
			case "clear": this.items = op.all ? [] : this.items.filter((i) => !("id" in i) || i.id !== op.id); break;
			case "bg": this.bg = op.color; break;
			case "size": this.world = { w: op.w, h: op.h }; break;
			case "tracer": this.tracer = op.n; break;
		}
	}

	private draw(now = performance.now()) {
		const r = this.el.getBoundingClientRect();
		const dpr = devicePixelRatio || 1;
		const W = Math.max(1, Math.floor(r.width)), H = Math.max(1, Math.floor(r.height));
		if (this.canvas.width !== W * dpr || this.canvas.height !== H * dpr) {
			this.canvas.width = W * dpr; this.canvas.height = H * dpr;
			this.canvas.style.width = W + "px"; this.canvas.style.height = H + "px";
		}
		const c = this.ctx;
		const scale = Math.min(W / this.world.w, H / this.world.h) * dpr;
		c.setTransform(1, 0, 0, 1, 0, 0);
		c.fillStyle = getComputedStyle(this.el).getPropertyValue("--panel").trim() || "#808080"; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
		c.setTransform(scale, 0, 0, -scale, this.canvas.width / 2, this.canvas.height / 2);
		c.fillStyle = this.bg; c.fillRect(-this.world.w / 2, -this.world.h / 2, this.world.w, this.world.h);
		c.lineCap = "round"; c.lineJoin = "round";
		for (const it of this.items) this.item(it, scale);
		// The command being animated, part way.
		const a = this.anim;
		const shown = new Map<number, T>();
		if (a) {
			const p = a.dur ? Math.min(1, (now - a.t0) / a.dur) : 1;
			const t = { ...a.from };
			if (a.op.op === "line" || a.op.op === "move") {
				const x1 = a.op.x1 ?? a.op.x, y1 = a.op.y1 ?? a.op.y;
				t.x = a.from.x + (x1 - a.from.x) * p; t.y = a.from.y + (y1 - a.from.y) * p;
				if (a.op.op === "line") this.item({ k: "line", id: a.op.id, x0: a.from.x, y0: a.from.y, x1: t.x, y1: t.y, color: a.op.color, w: a.op.w }, scale);
			} else if (a.op.op === "turn") {
				const d = ((a.op.h - a.from.h + 540) % 360) - 180;
				t.h = a.from.h + d * p;
			}
			shown.set(a.op.id, t);
		}
		for (const [id, t] of this.turtles) if (t.v) this.shape(shown.get(id) ?? t, t.shape, t.pen, t.fill, scale);
	}

	private item(it: Item, scale: number) {
		const c = this.ctx;
		switch (it.k) {
			case "line": c.strokeStyle = it.color; c.lineWidth = Math.max(it.w, 1 / scale * (devicePixelRatio || 1)); c.beginPath(); c.moveTo(it.x0, it.y0); c.lineTo(it.x1, it.y1); c.stroke(); break;
			case "fill": c.fillStyle = it.color; c.beginPath(); it.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill("evenodd"); break;
			case "dot": c.fillStyle = it.color; c.beginPath(); c.arc(it.x, it.y, it.size / 2, 0, Math.PI * 2); c.fill(); break;
			case "text": {
				c.save(); c.scale(1, -1);
				const [name, size, style] = it.font;
				c.font = `${/bold/.test(style) ? "bold " : ""}${/italic/.test(style) ? "italic " : ""}${size * 1.33}px ${name}, sans-serif`;
				c.fillStyle = it.color; c.textAlign = (it.align === "center" ? "center" : it.align === "right" ? "right" : "left"); c.textBaseline = "alphabetic";
				c.fillText(it.text, it.x, -it.y); c.restore(); break;
			}
			case "stamp": this.shape(it, it.shape, it.pen, it.fill, scale); break;
		}
	}

	private shape(t: { x: number; y: number; h: number }, shape: string, pen: string, fill: string, scale: number) {
		const c = this.ctx;
		const s = (devicePixelRatio || 1) / scale; // shapes keep their screen size
		c.save();
		c.translate(t.x, t.y); c.rotate((t.h * Math.PI) / 180); c.scale(s, s);
		c.fillStyle = fill; c.strokeStyle = pen; c.lineWidth = 1;
		c.beginPath();
		if (shape === "circle") c.arc(0, 0, 10, 0, Math.PI * 2);
		else if (shape === "square") c.rect(-10, -10, 20, 20);
		else if (shape === "triangle") { c.moveTo(10, 0); c.lineTo(-8, 9); c.lineTo(-8, -9); }
		else if (shape === "turtle") {
			c.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2); c.moveTo(16, 0); c.arc(13, 0, 3.5, 0, Math.PI * 2);
			for (const [x, y] of [[6, 8], [6, -8], [-6, 8], [-6, -8]]) { c.moveTo(x + 3, y); c.arc(x, y, 3, 0, Math.PI * 2); }
		} else { c.moveTo(9, 0); c.lineTo(-5, 6); c.lineTo(-2, 0); c.lineTo(-5, -6); } // classic arrow
		c.closePath(); c.fill(); c.stroke();
		c.restore();
	}
}
