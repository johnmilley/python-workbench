// The Step panel: replays a run recorded by guest/pytrace.py one step at a
// time: the line (marked in the editor), the call stack with each frame's
// variables (what changed since the last step is highlighted), and the output so far.

export interface Val { t: string; r?: string; n?: number; items?: Array<Val | [Val, Val]>; more?: number; fields?: Record<string, Val> }
interface Frame { func: string; file: string; line: number; vars: Record<string, Val> }
interface Step { file: string; line: number; event: string; stack: Frame[]; globals: Record<string, Val>; out: number; returned?: Val; exception?: string }
export interface Trace { program: string; steps: Step[]; output: string; truncated: boolean; error: { type: string; message: string; file: string | null; line: number | null } | null; code: number }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function show(v: Val): string {
	if (v.items) {
		const isDict = v.t === "dict";
		const open = { list: "[", tuple: "(", set: "{", frozenset: "{", dict: "{" }[v.t] ?? "[";
		const close = { list: "]", tuple: ")", set: "}", frozenset: "}", dict: "}" }[v.t] ?? "]";
		const kids = v.items.map((it, i) => isDict
			? `<span class="kv">${show((it as [Val, Val])[0])}: ${show((it as [Val, Val])[1])}</span>`
			: `<span class="cell"><i>${v.t === "list" || v.t === "tuple" ? i : ""}</i>${show(it as Val)}</span>`).join("");
		return `<span class="coll ${esc(v.t)}" title="${esc(v.t)}, ${v.n} item${v.n === 1 ? "" : "s"}">${open}${kids}${v.more ? `<span class="more">+${v.more} more</span>` : ""}${close}</span>`;
	}
	if (v.fields) return `<span class="obj">${esc(v.r ?? v.t)}${Object.entries(v.fields).map(([k, f]) => `<span class="kv">.${esc(k)} = ${show(f)}</span>`).join("")}</span>`;
	return `<span class="val ${esc(v.t)}">${esc(v.r ?? "")}</span>`;
}

export class Stepper {
	readonly el: HTMLElement;
	private trace: Trace | null = null;
	private i = 0;
	private slider: HTMLInputElement;
	private count: HTMLElement;
	private now: HTMLElement;
	private frames: HTMLElement;
	private out: HTMLElement;
	/** Show this step's line in the editor. */
	onStep: (file: string, line: number) => void = () => {};

	constructor() {
		this.el = document.createElement("div");
		this.el.className = "stepper";
		this.el.tabIndex = 0;
		this.el.innerHTML = `
			<div class="panel-empty"><p><b>Step through your program</b></p><p>Press <b>Step</b> (F6) to run the file with a recorder on. Then move through it one line at a time and watch the variables change.</p></div>
			<div class="step-ui" hidden>
				<div class="step-bar">
					<button class="btn icon" data-go="first" title="First step (Home)">⏮</button>
					<button class="btn icon" data-go="prev" title="Back one step (←)">◀</button>
					<button class="btn icon" data-go="next" title="Forward one step (→)">▶</button>
					<button class="btn icon" data-go="last" title="Last step (End)">⏭</button>
					<span class="count"></span>
				</div>
				<input type="range" min="0" value="0" class="slider" aria-label="Step">
				<div class="now"></div>
				<div class="frames"></div>
				<h4>Output so far</h4>
				<pre class="out"></pre>
			</div>`;
		this.slider = this.el.querySelector(".slider")!;
		this.count = this.el.querySelector(".count")!;
		this.now = this.el.querySelector(".now")!;
		this.frames = this.el.querySelector(".frames")!;
		this.out = this.el.querySelector(".out")!;
		this.slider.oninput = () => this.go(+this.slider.value);
		this.el.querySelectorAll<HTMLButtonElement>("[data-go]").forEach((b) => (b.onclick = () => this.move(b.dataset.go!)));
		this.el.addEventListener("keydown", (e) => {
			const k = { ArrowRight: "next", ArrowLeft: "prev", Home: "first", End: "last" }[e.key];
			if (k) { e.preventDefault(); this.move(k); }
		});
	}

	get loaded() { return !!this.trace; }

	load(trace: Trace) {
		this.trace = trace;
		this.el.querySelector<HTMLElement>(".panel-empty")!.hidden = true;
		this.el.querySelector<HTMLElement>(".step-ui")!.hidden = false;
		this.slider.max = String(Math.max(0, trace.steps.length - 1));
		this.go(0);
		this.el.focus();
	}

	private move(where: string) {
		if (!this.trace) return;
		const n = this.trace.steps.length - 1;
		this.go(where === "first" ? 0 : where === "last" ? n : where === "next" ? Math.min(n, this.i + 1) : Math.max(0, this.i - 1));
	}

	go(i: number) {
		const tr = this.trace;
		if (!tr || !tr.steps.length) return;
		this.i = i;
		this.slider.value = String(i);
		const s = tr.steps[i], prev = tr.steps[i - 1];
		const last = i === tr.steps.length - 1;
		this.count.textContent = `Step ${i + 1} of ${tr.steps.length}${tr.truncated ? " (recording stopped here: too many steps)" : ""}`;
		let what = `About to run <b>line ${s.line}</b>`;
		if (s.event === "return") what = s.returned && s.stack.length > 1 ? `<b>${esc(s.stack[s.stack.length - 1].func)}()</b> returns ${show(s.returned)}` : `Finished`;
		if (s.event === "exception") what = `Error on line ${s.line}: <b>${esc(s.exception ?? "")}</b>`;
		if (last && tr.error) what = `The program stopped with an error: <b>${esc(tr.error.type)}: ${esc(tr.error.message)}</b>`;
		this.now.innerHTML = `${what}${s.file !== tr.program ? ` <small>in ${esc(s.file)}</small>` : ""}`;
		this.now.className = "now" + (s.event === "exception" || (last && tr.error) ? " bad" : "");
		// Frames: the main program's variables, then each function call, innermost last.
		const prevVars = (name: string, depth: number) => (depth === 0 ? prev?.globals : prev?.stack[depth]?.vars)?.[name];
		const table = (vars: Record<string, Val>, depth: number) => {
			const names = Object.keys(vars);
			if (!names.length) return `<p class="none">no variables yet</p>`;
			return `<table>${names.map((n) => {
				const before = prevVars(n, depth);
				const changed = !before || JSON.stringify(before) !== JSON.stringify(vars[n]);
				return `<tr class="${changed && i > 0 ? "changed" : ""}"><td class="name">${esc(n)}</td><td>${show(vars[n])}</td></tr>`;
			}).join("")}</table>`;
		};
		const parts = [`<div class="frame"><h4>Main program</h4>${table(s.globals, 0)}</div>`];
		s.stack.slice(1).forEach((f, d) => parts.push(`<div class="frame call"><h4>${esc(f.func)}() <small>line ${f.line}</small></h4>${table(f.vars, d + 1)}</div>`));
		this.frames.innerHTML = parts.join("");
		this.out.textContent = tr.output.slice(0, s.out) || "(nothing yet)";
		this.out.scrollTop = this.out.scrollHeight;
		this.onStep(s.file, s.line);
	}

	clear() {
		this.trace = null;
		this.el.querySelector<HTMLElement>(".panel-empty")!.hidden = false;
		this.el.querySelector<HTMLElement>(".step-ui")!.hidden = true;
	}
}
