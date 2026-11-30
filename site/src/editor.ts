// The code editor: CodeMirror 6 with Python, one EditorState per open file,
// ruff's checks as you type (run in the guest), an error-line marker for crashes,
// and the current-line marker for step-through.
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, Decoration, dropCursor, rectangularSelection } from "@codemirror/view";
import { EditorState, StateEffect, StateField, Compartment, type Extension } from "@codemirror/state";
import { python, pythonLanguage, globalCompletion, localCompletionSource } from "@codemirror/lang-python";
import { indentUnit, bracketMatching, foldGutter, syntaxHighlighting, indentOnInput, HighlightStyle, foldKeymap } from "@codemirror/language";
import { defaultKeymap, history, historyKeymap, indentWithTab, toggleComment } from "@codemirror/commands";
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { tags as t } from "@lezer/highlight";

const highlight = HighlightStyle.define([
	{ tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword], color: "var(--hl-keyword)", fontWeight: "600" },
	{ tag: [t.string, t.special(t.string)], color: "var(--hl-string)" },
	{ tag: [t.number, t.bool, t.null], color: "var(--hl-number)" },
	{ tag: t.comment, color: "var(--hl-comment)", fontStyle: "italic" },
	{ tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--hl-function)" },
	{ tag: t.definition(t.function(t.variableName)), color: "var(--hl-function)", fontWeight: "600" },
	{ tag: [t.className, t.definition(t.className)], color: "var(--hl-class)" },
	{ tag: [t.standard(t.variableName), t.self], color: "var(--hl-builtin)" },
	{ tag: t.operator, color: "var(--hl-operator)" },
	{ tag: t.invalid, color: "var(--err)" },
]);

const theme = EditorView.theme({
	"&": { height: "100%", fontSize: "var(--code-size)", backgroundColor: "var(--editor-bg)", color: "var(--fg)" },
	".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6" },
	".cm-content": { caretColor: "var(--fg)", padding: "8px 0" },
	".cm-gutters": { backgroundColor: "var(--editor-bg)", color: "var(--faint)", border: "none" },
	".cm-activeLine": { backgroundColor: "var(--active-line)" },
	".cm-activeLineGutter": { backgroundColor: "var(--active-line)", color: "var(--fg)" },
	"&.cm-focused .cm-cursor": { borderLeftColor: "var(--fg)", borderLeftWidth: "2px" },
	".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "var(--selection) !important" },
	".cm-matchingBracket": { backgroundColor: "var(--bracket)", outline: "none" },
	".cm-tooltip": { backgroundColor: "var(--card)", border: "1px solid var(--line)", color: "var(--fg)" },
	".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--accent)", color: "#fff" },
	".cm-error-line": { backgroundColor: "var(--err-line)" },
	".cm-step-line": { backgroundColor: "var(--step-line)", boxShadow: "inset 3px 0 0 var(--accent)" },
	".cm-step-next": { backgroundColor: "var(--step-next)" },
	".cm-diagnostic": { fontFamily: "var(--font-sans)", fontSize: "13px" },
});

// Line markers: the crash line, and the step-through line.
const setError = StateEffect.define<number | null>();
const setStep = StateEffect.define<{ line: number; next?: number } | null>();
const markers = StateField.define<{ error: number | null; step: { line: number; next?: number } | null }>({
	create: () => ({ error: null, step: null }),
	update(v, tr) {
		for (const e of tr.effects) {
			if (e.is(setError)) v = { ...v, error: e.value };
			if (e.is(setStep)) v = { ...v, step: e.value };
		}
		if (tr.docChanged && v.error !== null) v = { ...v, error: null }; // edited: the old error no longer applies
		return v;
	},
});
const markerDecos = EditorView.decorations.compute([markers], (state) => {
	const v = state.field(markers);
	const out: Array<ReturnType<ReturnType<typeof Decoration.line>["range"]>> = [];
	const line = (n: number, cls: string) => {
		if (n < 1 || n > state.doc.lines) return;
		out.push(Decoration.line({ class: cls }).range(state.doc.line(n).from));
	};
	if (v.step) { line(v.step.line, "cm-step-line"); }
	if (v.error) line(v.error, "cm-error-line");
	out.sort((a, b) => a.from - b.from);
	return Decoration.set(out, true);
});

/** The one changed span between two texts (common start and end kept), or null if equal. */
function diff(a: string, b: string): { from: number; to: number; insert: string } | null {
	if (a === b) return null;
	let start = 0;
	const max = Math.min(a.length, b.length);
	while (start < max && a.charCodeAt(start) === b.charCodeAt(start)) start++;
	let end = 0;
	while (end < max - start && a.charCodeAt(a.length - 1 - end) === b.charCodeAt(b.length - 1 - end)) end++;
	return { from: start, to: a.length - end, insert: b.slice(start, b.length - end) };
}

export interface EditorHost {
	/** ruff check for this text (diagnostics with 1-based rows/cols), or null when Linux isn't ready. */
	check(path: string, text: string): Promise<Array<{ code: string; message: string; row: number; col: number; endRow: number; endCol: number; severity: "error" | "warning" }> | null>;
	changed(path: string, text: string): void;
	run(): void;
	format(): void;
}

export class Editor {
	readonly view: EditorView;
	private states = new Map<string, EditorState>();
	path: string | null = null;
	private fontCompartment = new Compartment();

	constructor(parent: HTMLElement, private host: EditorHost) {
		this.view = new EditorView({ parent, state: this.makeState("", "") });
	}

	private extensions(path: string): Extension[] {
		const isPy = path.endsWith(".py");
		return [
			lineNumbers(), highlightActiveLineGutter(), foldGutter(), drawSelection(), dropCursor(), rectangularSelection(),
			history(), indentOnInput(), bracketMatching(), closeBrackets(), highlightActiveLine(), highlightSelectionMatches(),
			indentUnit.of("    "), EditorState.tabSize.of(4),
			isPy ? [python(), pythonLanguage.data.of({ autocomplete: localCompletionSource }), pythonLanguage.data.of({ autocomplete: globalCompletion })] : [],
			autocompletion({ activateOnTyping: true }),
			syntaxHighlighting(highlight), theme, markers, markerDecos,
			isPy ? [lintGutter(), linter((view) => this.lint(view, path), { delay: 600 })] : [],
			keymap.of([
				{ key: "Mod-Enter", run: () => { this.host.run(); return true; } },
				{ key: "Shift-Alt-f", run: () => { this.host.format(); return true; } },
				{ key: "Mod-/", run: toggleComment },
				...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, indentWithTab,
			]),
			EditorView.updateListener.of((u) => { if (u.docChanged && this.path === path) this.host.changed(path, u.state.doc.toString()); }),
			this.fontCompartment.of([]),
			EditorView.lineWrapping,
		];
	}

	private makeState(path: string, text: string) {
		return EditorState.create({ doc: text, extensions: this.extensions(path) });
	}

	private async lint(view: EditorView, path: string): Promise<Diagnostic[]> {
		const text = view.state.doc.toString();
		const found = await this.host.check(path, text).catch(() => null);
		if (!found || view.state.doc.toString() !== text) return [];
		const doc = view.state.doc;
		const pos = (row: number, col: number) => {
			const line = doc.line(Math.min(Math.max(row, 1), doc.lines));
			return Math.min(line.from + Math.max(col - 1, 0), line.to);
		};
		return found.map((d) => {
			const from = pos(d.row, d.col);
			let to = pos(d.endRow, d.endCol);
			if (to <= from) to = Math.min(from + 1, doc.line(Math.min(Math.max(d.row, 1), doc.lines)).to);
			return { from, to, severity: d.severity, message: d.message, source: d.code };
		});
	}

	/** Show a file (keeping each file's own undo history and cursor). */
	open(path: string, text: string) {
		if (this.path) this.states.set(this.path, this.view.state);
		let state = this.states.get(path);
		if (!state) state = this.makeState(path, text);
		else if (state.doc.toString() !== text) state = state.update({ changes: { from: 0, to: state.doc.length, insert: text } }).state;
		this.path = path;
		this.view.setState(state);
	}

	/** The file changed elsewhere (the other pane, a program, the shell, the folder): take the new
	 *  text, changing only the part that differs, so the cursor and scroll stay put. */
	replace(path: string, text: string) {
		if (path === this.path) {
			const c = diff(this.view.state.doc.toString(), text);
			if (c) this.view.dispatch({ changes: c });
		} else if (this.states.has(path)) {
			const s = this.states.get(path)!;
			const c = diff(s.doc.toString(), text);
			if (c) this.states.set(path, s.update({ changes: c }).state);
		}
	}

	close(path: string) {
		this.states.delete(path);
		if (this.path === path) { this.path = null; this.view.setState(this.makeState("", "")); }
	}

	rename(from: string, to: string) {
		const s = from === this.path ? this.view.state : this.states.get(from);
		this.states.delete(from);
		if (s) this.states.set(to, this.makeState(to, s.doc.toString()));
		if (this.path === from) { this.path = null; this.open(to, s?.doc.toString() ?? ""); }
	}

	text() { return this.view.state.doc.toString(); }
	focus() { this.view.focus(); }

	goto(line: number, col = 1) {
		const doc = this.view.state.doc;
		const l = doc.line(Math.min(Math.max(line, 1), doc.lines));
		this.view.dispatch({ selection: { anchor: Math.min(l.from + col - 1, l.to) }, scrollIntoView: true });
		this.view.focus();
	}

	markError(line: number | null) { this.view.dispatch({ effects: setError.of(line) }); if (line) this.goto(line); }
	markStep(line: number | null) {
		this.view.dispatch({ effects: setStep.of(line ? { line } : null) });
		if (line) {
			const l = this.view.state.doc.line(Math.min(line, this.view.state.doc.lines));
			this.view.dispatch({ effects: EditorView.scrollIntoView(l.from, { y: "center" }) });
		}
	}

	setText(text: string) { this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: text } }); }
}
