// The terminal panel: "Output" (each Run's program, keyboard input included),
// "Shell" (a Linux shell in the workspace) and "Python" (the interactive
// interpreter). xterm.js views on guest ptys (vm.spawn).
import { Terminal, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import type { KernelHandle, Pty } from "unkernel";

export const DARK: ITheme = {
	background: "#121317", foreground: "#e6e6ea", cursor: "#e6e6ea", selectionBackground: "#3a4466",
	black: "#1d1f24", red: "#ff6b7a", green: "#56d48b", yellow: "#f2c55c", blue: "#6aa7ff", magenta: "#c792ea", cyan: "#4fd6c3", white: "#d0d0d6",
	brightBlack: "#7a7d86", brightRed: "#ff8b97", brightGreen: "#7ce3a6", brightYellow: "#f7d77f", brightBlue: "#8dbbff", brightMagenta: "#d8aef0", brightCyan: "#7ae4d6", brightWhite: "#ffffff",
};
export const LIGHT: ITheme = {
	background: "#ffffff", foreground: "#1f2328", cursor: "#1f2328", selectionBackground: "#c8d7f5",
	black: "#1f2328", red: "#cf222e", green: "#116329", yellow: "#9a6700", blue: "#0550ae", magenta: "#8250df", cyan: "#1b7c83", white: "#6e7781",
	brightBlack: "#57606a", brightRed: "#a40e26", brightGreen: "#1a7f37", brightYellow: "#7d4e00", brightBlue: "#0969da", brightMagenta: "#a475f9", brightCyan: "#3192aa", brightWhite: "#8c959f",
};

// xterm measures the font on a canvas, which can't read CSS variables: name it.
const MONO = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export type TabId = "output" | "shell" | "python";

interface View { term: Terminal; fit: FitAddon; host: HTMLElement; pty?: Pty; starting?: Promise<void> }

export class Terminals {
	readonly views: Record<TabId, View>;
	active: TabId = "output";
	private vm?: KernelHandle;
	private theme = DARK;
	private fontSize = 13;
	/** The program a Run started (Output tab), while it runs. */
	run?: Pty;
	onSwitch: (tab: TabId) => void = () => {};
	/** Something was typed in Shell or Python (the page then looks for files the user changed). */
	onActivity: () => void = () => {};

	constructor(private body: HTMLElement) {
		const make = (): View => {
			const term = new Terminal({ fontFamily: MONO, fontSize: this.fontSize, lineHeight: 1.2, cursorBlink: true, scrollback: 5000, theme: this.theme, convertEol: false });
			const fit = new FitAddon();
			term.loadAddon(fit);
			const host = document.createElement("div");
			host.className = "term";
			host.hidden = true;
			body.append(host);
			term.open(host);
			return { term, fit, host };
		};
		this.views = { output: make(), shell: make(), python: make() };
		this.views.output.term.write("\x1b[2mYour program's output appears here. Press Run (F5) to run the file you're editing.\x1b[0m\r\n");
		this.views.output.term.onData((d) => { if (this.run) this.run.write(d).catch(() => {}); });
		this.views.output.term.onResize(({ cols, rows }) => { try { this.run?.resize(cols, rows); } catch { /* ended */ } });
		new ResizeObserver(() => this.fit()).observe(body);
		// Measure again once the web font has loaded (it may not have, the first time).
		void document.fonts.load(`${this.fontSize}px "Geist Mono Variable"`).then(() => {
			for (const v of Object.values(this.views)) { v.term.options.fontFamily = "monospace"; v.term.options.fontFamily = MONO; }
			this.fit();
		});
		this.show("output");
	}

	attach(vm: KernelHandle) { this.vm = vm; }

	show(tab: TabId) {
		this.active = tab;
		for (const [id, v] of Object.entries(this.views) as Array<[TabId, View]>) v.host.hidden = id !== tab;
		this.fit();
		if (tab !== "output") void this.ensure(tab);
		this.views[tab].term.focus();
		this.onSwitch(tab);
	}

	/** Start the Shell or Python session (again, if it ended). */
	private ensure(tab: "shell" | "python"): Promise<void> {
		const v = this.views[tab];
		if (!this.vm || v.pty || v.starting) return v.starting ?? Promise.resolve();
		v.starting = (async () => {
			this.fitView(v);
			const opts = { cols: v.term.cols, rows: v.term.rows, cwd: "/home/user/work", env: { PYTHONSTARTUP: "", TERM: "xterm-256color", DISPLAY: ":0", SDL_AUDIODRIVER: "dummy", SDL_FRAMEBUFFER_ACCELERATION: "0", PYGAME_HIDE_SUPPORT_PROMPT: "1" } };
			const pty = tab === "shell" ? await this.vm!.spawn(undefined, [], opts) : await this.vm!.spawn("python3", [], opts);
			v.pty = pty;
			const dispose = v.term.onData((d) => { pty.write(d).catch(() => {}); if (d.includes("\r")) this.onActivity(); });
			void pty.output.pipeTo(new WritableStream({ write: (b) => { v.term.write(b); } })).catch(() => {});
			void pty.ended.then(() => {
				dispose.dispose();
				v.pty = undefined;
				v.term.write(`\r\n\x1b[2m[${tab === "python" ? "Python" : "the shell"} ended; ${this.active === tab ? "starting a new one" : "it restarts when you come back"}]\x1b[0m\r\n`);
				if (this.active === tab) void this.ensure(tab);
			}, () => {});
			v.starting = undefined;
		})();
		return v.starting;
	}

	/** Write to the Output tab. */
	print(s: string) { this.views.output.term.write(s); }
	clearOutput() { this.views.output.term.reset(); }
	outputSize() { const t = this.views.output.term; return { cols: t.cols, rows: t.rows }; }

	/** Connect a Run's program to the Output tab. */
	connect(pty: Pty) {
		this.run = pty;
		void pty.output.pipeTo(new WritableStream({ write: (b) => { this.views.output.term.write(b); } })).catch(() => {});
		void pty.ended.finally(() => { if (this.run === pty) this.run = undefined; }).catch(() => {});
	}

	focus() { this.views[this.active].term.focus(); }

	setTheme(light: boolean) {
		this.theme = light ? LIGHT : DARK;
		for (const v of Object.values(this.views)) v.term.options.theme = this.theme;
	}

	setFontSize(px: number) {
		this.fontSize = px;
		for (const v of Object.values(this.views)) v.term.options.fontSize = px;
		this.fit();
	}

	fit() { this.fitView(this.views[this.active]); }
	private fitView(v: View) {
		try { v.fit.fit(); } catch { /* not laid out */ }
		try { v.pty?.resize(v.term.cols, v.term.rows); } catch { /* ended */ }
	}
}
