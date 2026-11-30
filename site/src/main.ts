// Python Workbench: an editor, a file tree, Run/Stop/Step, terminals, a
// turtle canvas and an error helper around real Python 3 on Linux (unkernel).
// The student's files live in the page (IndexedDB) and are mirrored into the
// guest's ~/work both ways; the Linux disk is a fresh copy on every visit.
import "./style.css";
import { checkSupport, createKernel, fetchRoutes, type KernelHandle, type Pty } from "unkernel";
import { Workspace, isText } from "./store.ts";
import { Editor } from "./editor.ts";
import { Terminals, type TabId } from "./terminals.ts";
import { TurtleCanvas } from "./turtle.ts";
import { Desktop } from "./desktop.ts";
import { WindowManager } from "./wm.ts";
import { Packages } from "./packages.ts";
import { pypiRoutes } from "./net.ts";
import { Internet } from "./internet.ts";
import { FolderSync } from "./folder.ts";
import { Stepper, type Trace } from "./stepper.ts";
import { explain, type PyError } from "./errors.ts";
import { zip } from "./zip.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const WORK = "/home/user/work";
const TURTLE_PORT = 7100;
const prefs = JSON.parse(localStorage.getItem("pyide:prefs") ?? "{}") as { theme?: string; size?: number; termSize?: number; split?: "right" | "down"; split2?: string; splitAt?: number; open?: string[]; active?: string; expanded?: string[] };
const savePrefs = () => localStorage.setItem("pyide:prefs", JSON.stringify(prefs));

// ---- toast and dialogs ---------------------------------------------------------------
const toastEl = $("toast");
let toastTimer = 0;
function toast(msg: string, ms = 3500) {
	toastEl.textContent = msg;
	toastEl.hidden = false;
	clearTimeout(toastTimer);
	toastTimer = window.setTimeout(() => (toastEl.hidden = true), ms);
}
function ask(title: string, value = "", check?: (v: string) => string | null): Promise<string | null> {
	const d = $<HTMLDialogElement>("ask");
	const input = d.querySelector("input")!, msg = d.querySelector<HTMLElement>(".msg")!;
	d.querySelector("h3")!.textContent = title;
	input.value = value;
	msg.textContent = "";
	return new Promise((resolve) => {
		const form = d.querySelector("form")!;
		form.onsubmit = (e) => {
			if ((e.submitter as HTMLButtonElement | null)?.value === "cancel") return;
			const v = input.value.trim();
			const problem = check?.(v) ?? (v ? null : "Type a name.");
			if (problem) { e.preventDefault(); msg.textContent = problem; }
		};
		// Enter submits with OK (Cancel is a plain button); Esc and Cancel close with no answer.
		d.querySelector<HTMLButtonElement>('button[value="cancel"]')!.onclick = () => d.close("cancel");
		d.onclose = () => resolve(d.returnValue === "ok" ? input.value.trim() : null);
		d.returnValue = "";
		d.showModal();
		const dot = value.lastIndexOf(".");
		input.setSelectionRange(0, dot > 0 ? dot : value.length);
	});
}

// ---- theme and text size -----------------------------------------------------------------
const systemLight = matchMedia("(prefers-color-scheme: light)");
const isLight = () => (prefs.theme ?? (systemLight.matches ? "light" : "dark")) === "light";
function applyTheme() {
	document.documentElement.dataset.theme = isLight() ? "light" : "dark";
	$("theme").textContent = isLight() ? "☾" : "☀";
	terms?.setTheme(isLight());
}
$("theme").onclick = () => { prefs.theme = isLight() ? "dark" : "light"; savePrefs(); applyTheme(); };
systemLight.addEventListener("change", () => { if (!prefs.theme) applyTheme(); });
function applySize() {
	document.documentElement.style.setProperty("--code-size", (prefs.size ?? 14) + "px");
	terms?.setFontSize(prefs.termSize ?? 13);
}
const sizer = (key: "size" | "termSize", def: number, d: number) => () => { prefs[key] = Math.max(9, Math.min(28, (prefs[key] ?? def) + d)); savePrefs(); applySize(); };
$("bigger").onclick = sizer("size", 14, 1);
$("smaller").onclick = sizer("size", 14, -1);
$("term-bigger").onclick = sizer("termSize", 13, 1);
$("term-smaller").onclick = sizer("termSize", 13, -1);

// ---- the windows ----------------------------------------------------------------------------
const turtle = new TurtleCanvas();
const stepper = new Stepper();
const helpPane = ($<HTMLTemplateElement>("help-tpl").content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
const packages = new Packages();
const wm = new WindowManager($("desk"), $("tasks"));
const ICON = {
	files: `<svg width="13" height="13" viewBox="0 0 16 16"><path d="M1.5 4a1.5 1.5 0 0 1 1.5-1.5h3l1.5 1.5h5.5a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 12z" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`,
	editor: `<svg width="13" height="13" viewBox="0 0 16 16"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
	terminal: `<svg width="13" height="13" viewBox="0 0 16 16"><path d="M3 4.5l3.5 3.5L3 11.5M8.5 12h4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
	turtle: `<svg width="13" height="13" viewBox="0 0 16 16"><ellipse cx="8" cy="8.5" rx="4" ry="4.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="2.6" r="1.4" fill="currentColor"/><path d="M3.5 5.5l-1.5-1M12.5 5.5l1.5-1M3.5 12l-1.5 1M12.5 12l1.5 1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
	step: `<svg width="13" height="13" viewBox="0 0 16 16"><path d="M3 3v10M6.5 8h7M10.5 4.5L14 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
	packages: `<svg width="13" height="13" viewBox="0 0 16 16"><path d="M8 1.5l6 3v7l-6 3-6-3v-7zM2 4.5l6 3 6-3M8 7.5v7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
	help: `<svg width="13" height="13" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".9" fill="currentColor"/></svg>`,
};
// The starting arrangement: files | editor over terminal | a tool column.
const SIDE = { x: 0.69, y: 0, w: 0.31, h: 1 };
wm.add("files", "Files", $("files"), { x: 0, y: 0, w: 0.17, h: 1 }, { tools: $("files-tools"), icon: ICON.files });
wm.add("editor", "Editor", $("center"), { x: 0.17, y: 0, w: 0.52, h: 0.64 }, { tools: $("editor-tools"), icon: ICON.editor });
wm.add("terminal", "Terminal", $("bottom"), { x: 0.17, y: 0.64, w: 0.52, h: 0.36 }, { tools: $("term-tools"), icon: ICON.terminal });
wm.add("turtle", "Turtle", turtle.el, SIDE, { open: false, tools: $("turtle-tools"), icon: ICON.turtle });
wm.add("step", "Step", stepper.el, SIDE, { open: false, icon: ICON.step });
wm.add("packages", "Packages", packages.el, SIDE, { open: false, icon: ICON.packages });
wm.add("help", "Help", helpPane, SIDE, { icon: ICON.help });
$("arrange").onclick = () => wm.arrange();
// A phone shows one window at a time: start with the code.
const phone = matchMedia("(max-width: 760px)");
if (phone.matches) wm.show("editor");
$<HTMLInputElement>("turtle-instant").onchange = (e) => turtle.setInstant((e.target as HTMLInputElement).checked);
$("turtle-save").onclick = () => { const a = document.createElement("a"); a.href = turtle.png(); a.download = "turtle.png"; a.click(); };
turtle.onStart = () => wm.show("turtle");
// Programs' own windows (tkinter) float over everything, with the whole desk to use.
const desktop = new Desktop($("programs"), $("prog-tasks"));
// ---- the internet (a Wisp relay) ------------------------------------------------------------
const internet = new Internet();
const netDialog = $<HTMLDialogElement>("net-dialog");
const relayInput = $<HTMLInputElement>("relay-url");
function showNet() {
	const b = $("net");
	const label = { off: "Internet: off", connecting: "Connecting…", on: "Internet: on", error: "Internet: off" }[internet.state];
	b.querySelector(".txt")!.textContent = label;
	b.className = `btn ghost net ${internet.state}`;
	b.title = internet.state === "on" ? `Programs reach the internet through the relay at ${internet.url}` : "Internet for your programs";
	const msg = netDialog.querySelector<HTMLElement>(".net-msg")!;
	msg.className = `net-msg ${internet.state}`;
	msg.textContent = internet.state === "on" ? `Connected to ${internet.url}. Try it in the Shell: curl https://example.com` : internet.state === "connecting" ? "Connecting…" : internet.error;
	$<HTMLButtonElement>("net-off").disabled = internet.state !== "on";
}
internet.onChange = showNet;
$("net").onclick = () => { relayInput.value = internet.url; showNet(); netDialog.showModal(); };
$("net-close").onclick = () => netDialog.close();
$("net-off").onclick = () => internet.off();
netDialog.querySelector("form")!.onsubmit = (e) => {
	e.preventDefault();
	void internet.connect(relayInput.value).then((ok) => { if (ok) setTimeout(() => netDialog.close(), 900); });
};
showNet();
if (internet.wanted) void internet.connect(); // it was on last time

// A package guide's example: examples/<package>/<file>, opened ready to run. An edited copy is kept:
// the example then gets the next free name.
packages.onExample = (path, code) => void (async () => {
	let target = path;
	for (let n = 2; ws.has(target) && ws.text(target) !== code; n++) target = path.replace(/(\.py)?$/, `_${n}$1`);
	const parts = target.split("/");
	for (let i = 1; i < parts.length; i++) { const dir = parts.slice(0, i).join("/") + "/"; if (!ws.has(dir)) await ws.mkdir(dir); expanded.add(dir); }
	if (!ws.has(target)) await ws.write(target, code);
	openFile(target);
	wm.show("editor");
	toast(`${target}: press Run (F5) to try it.`);
})();
packages.onBusy = (busy) => { if (busy) $("status").querySelector(".txt")!.textContent = "Installing packages…"; else setRunning(running); };

// ---- terminals --------------------------------------------------------------------------------
const terms = new Terminals($("terms"));
document.querySelectorAll<HTMLElement>("[data-term]").forEach((b) => (b.onclick = () => terms.show(b.dataset.term as TabId)));
terms.onSwitch = (tab) => document.querySelectorAll<HTMLElement>("[data-term]").forEach((b) => b.classList.toggle("active", b.dataset.term === tab));
$("clear-output").onclick = () => { if (terms.active === "output") terms.clearOutput(); else terms.views[terms.active].term.clear(); };

// ---- the workspace, the file tree and the editor tabs --------------------------------------------
const ws = new Workspace();
let vm: KernelHandle | undefined;
const editor = new Editor($("editor"), {
	check: (path, text) => ruffCheck(path, text),
	changed: (path, text) => { editor2.replace(path, text); edited(path, text); },
	run: () => void run("run"),
	format: () => void format(),
});
let saveTimer = 0;
function edited(path: string, text: string) { pendingText.set(path, text); clearTimeout(saveTimer); saveTimer = window.setTimeout(flushEditor, 300); }

// ---- the split: a second pane with its own file (or the same one) ------------------------------------
const editor2 = new Editor($("editor2"), {
	check: (path, text) => ruffCheck(path, text),
	changed: (path, text) => { editor.replace(path, text); edited(path, text); },
	run: () => void run("run"),
	format: () => toast("Format works on the file in the main pane."),
});
const pane2File = $<HTMLSelectElement>("pane2-file");
const editable = () => ws.paths().filter((p) => !p.endsWith("/") && (isText(p) || typeof ws.get(p)?.data === "string"));
function showSplit() {
	const on = !!prefs.split;
	$("panes").className = on ? `split-${prefs.split}` : "";
	$("pane2").hidden = $("pane-split").hidden = !on;
	$("split-right").classList.toggle("on", prefs.split === "right");
	$("split-down").classList.toggle("on", prefs.split === "down");
	$("panes").style.setProperty("--split-at", `${(prefs.splitAt ?? 0.5) * 100}%`);
	if (!on) return;
	const files = editable();
	if (!prefs.split2 || !ws.has(prefs.split2)) prefs.split2 = open.find((p) => p !== active) ?? active ?? files[0];
	pane2File.innerHTML = files.map((p) => `<option${p === prefs.split2 ? " selected" : ""}>${esc(p)}</option>`).join("");
	if (prefs.split2 && editor2.path !== prefs.split2) editor2.open(prefs.split2, ws.text(prefs.split2));
}
function setSplit(dir: "right" | "down" | undefined) { prefs.split = prefs.split === dir ? undefined : dir; savePrefs(); showSplit(); }
$("split-right").onclick = () => setSplit("right");
$("split-down").onclick = () => setSplit("down");
$("pane2-close").onclick = () => setSplit(undefined);
pane2File.onchange = () => { flushEditor(); prefs.split2 = pane2File.value; savePrefs(); editor2.open(prefs.split2, ws.text(prefs.split2)); };
$("pane-split").addEventListener("pointerdown", (e) => {
	const bar = e.currentTarget as HTMLElement;
	bar.setPointerCapture(e.pointerId);
	const box = $("panes").getBoundingClientRect();
	const mv = (ev: PointerEvent) => {
		const f = prefs.split === "down" ? (ev.clientY - box.top) / box.height : (ev.clientX - box.left) / box.width;
		prefs.splitAt = Math.min(0.85, Math.max(0.15, f));
		$("panes").style.setProperty("--split-at", `${prefs.splitAt * 100}%`);
	};
	const up = () => { bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); savePrefs(); };
	bar.addEventListener("pointermove", mv);
	bar.addEventListener("pointerup", up);
});
const pendingText = new Map<string, string>();
function flushEditor() {
	for (const [p, t] of pendingText) if (ws.text(p) !== t) void ws.write(p, t);
	pendingText.clear();
}

let open: string[] = [];
let active: string | null = null;
const expanded = new Set<string>(prefs.expanded ?? []);

function openFile(path: string) {
	if (!ws.has(path) || path.endsWith("/")) return;
	const e = ws.get(path)!;
	if (!isText(path) && typeof e.data !== "string") { download(path); return; }
	flushEditor();
	if (!open.includes(path)) open.push(path);
	active = path;
	editor.open(path, ws.text(path));
	prefs.open = open; prefs.active = path; savePrefs();
	renderTabs(); renderTree(); updateTarget();
	if (phone.matches && wm.top() === "files") wm.show("editor");
}
function closeFile(path: string) {
	flushEditor();
	open = open.filter((p) => p !== path);
	editor.close(path);
	if (active === path) { active = null; const next = open[open.length - 1]; if (next) openFile(next); }
	prefs.open = open; savePrefs();
	renderTabs(); renderTree(); updateTarget();
}
function renderTabs() {
	const tabs = $("tabs");
	tabs.replaceChildren(...open.map((p) => {
		const t = document.createElement("div");
		t.className = "tab" + (p === active ? " active" : "");
		t.title = p;
		t.innerHTML = `<span>${esc(p.split("/").pop()!)}</span><span class="x" title="Close">×</span>`;
		t.onclick = (e) => ((e.target as HTMLElement).classList.contains("x") ? closeFile(p) : openFile(p));
		t.onauxclick = (e) => { if (e.button === 1) closeFile(p); };
		return t;
	}));
}

function renderTree() {
	if (prefs.split) queueMicrotask(showSplit);
	const tree = $("tree");
	const paths = ws.paths();
	const rows: HTMLElement[] = [];
	const children = (dir: string) => {
		const kids = new Set<string>();
		for (const p of paths) {
			if (!p.startsWith(dir) || p === dir) continue;
			const rest = p.slice(dir.length);
			const i = rest.indexOf("/");
			kids.add(i < 0 ? dir + rest : dir + rest.slice(0, i + 1));
		}
		return [...kids].sort((a, b) => (a.endsWith("/") === b.endsWith("/") ? a.localeCompare(b) : a.endsWith("/") ? -1 : 1));
	};
	const walk = (dir: string, depth: number) => {
		for (const p of children(dir)) {
			const isDir = p.endsWith("/");
			const name = p.slice(dir.length).replace(/\/$/, "");
			const row = document.createElement("div");
			row.className = "row" + (p === active ? " active" : "");
			row.style.paddingLeft = 10 + depth * 14 + "px";
			row.setAttribute("role", "treeitem");
			const icon = isDir ? (expanded.has(p) ? "▾" : "▸") : name.endsWith(".py") ? "🐍" : "📄";
			row.innerHTML = `<span class="ico${name.endsWith(".py") ? " py" : ""}">${icon}</span><span class="name">${esc(name)}</span><span class="acts">
				${isDir ? `<button data-a="newin" title="New file here">＋</button>` : `<button data-a="dl" title="Download">⤓</button>`}
				<button data-a="rename" title="Rename">✎</button><button data-a="rm" title="Delete">🗑</button></span>`;
			row.onclick = (e) => {
				const a = (e.target as HTMLElement).dataset.a;
				if (a === "rename") return void renameItem(p);
				if (a === "rm") return void removeItem(p);
				if (a === "dl") return download(p);
				if (a === "newin") return void newFile(p);
				if (isDir) { expanded.has(p) ? expanded.delete(p) : expanded.add(p); prefs.expanded = [...expanded]; savePrefs(); renderTree(); }
				else openFile(p);
			};
			rows.push(row);
			if (isDir && expanded.has(p)) walk(p, depth + 1);
		}
	};
	walk("", 0);
	tree.replaceChildren(...rows);
}

const validName = (dir: string, isDir = false) => (v: string) => {
	if (!v) return "Type a name.";
	if (/[\\:*?"<>|]/.test(v) || v.startsWith("/") || v.split("/").some((s) => s === ".." || s === ".")) return "That name has characters files can't use.";
	const p = dir + v + (isDir ? "/" : "");
	if (ws.has(p) || ws.has(p + "/")) return "Something with that name is already there.";
	return null;
};
async function newFile(dir = "") {
	const name = await ask(dir ? `New file in ${dir}` : "New file", ".py", validName(dir));
	if (!name) return;
	const path = dir + name;
	await ws.write(path, "");
	if (dir) expanded.add(dir);
	openFile(path);
}
async function newFolder() {
	const name = await ask("New folder", "", validName("", true));
	if (!name) return;
	await ws.mkdir(name);
	expanded.add(name.replace(/\/?$/, "/"));
	renderTree();
}
async function renameItem(p: string) {
	const isDir = p.endsWith("/");
	const parts = p.replace(/\/$/, "").split("/");
	const dir = parts.slice(0, -1).map((s) => s + "/").join("");
	const name = await ask("Rename", parts[parts.length - 1], (v) => (v === parts[parts.length - 1] ? null : validName(dir, isDir)(v)));
	if (!name || name === parts[parts.length - 1]) return;
	flushEditor();
	const to = dir + name + (isDir ? "/" : "");
	const moved = await ws.rename(p, to);
	for (const m of moved) {
		const from = p + m.slice(to.length);
		const i = open.indexOf(isDir ? from : p);
		if (i >= 0) { open[i] = m; editor.rename(isDir ? from : p, m); if (active === (isDir ? from : p)) active = m; }
		const old = isDir ? from : p;
		editor2.rename(old, m);
		if (prefs.split2 === old) { prefs.split2 = m; savePrefs(); }
	}
	renderTabs(); renderTree(); updateTarget();
}
async function removeItem(p: string) {
	if (!confirm(`Delete ${p}${p.endsWith("/") ? " and everything in it" : ""}? This can't be undone.`)) return;
	const gone = await ws.remove(p);
	for (const g of gone) if (open.includes(g)) closeFile(g);
	renderTree();
}
function download(p: string) {
	const e = ws.get(p);
	if (!e) return;
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([e.data as BlobPart]));
	a.download = p.split("/").pop()!;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("new-file").onclick = () => void newFile();
$("new-folder").onclick = () => void newFolder();
$("upload").onclick = () => $("upload-input").click();
$<HTMLInputElement>("upload-input").onchange = async (e) => {
	const input = e.target as HTMLInputElement;
	for (const f of input.files ?? []) {
		const bytes = new Uint8Array(await f.arrayBuffer());
		await ws.write(f.name, isText(f.name) ? new TextDecoder().decode(bytes) : bytes);
	}
	toast(`Uploaded ${input.files?.length ?? 0} file(s)`);
	input.value = "";
};
$("download-all").onclick = () => {
	flushEditor();
	const enc = new TextEncoder();
	const files = ws.paths().filter((p) => !p.endsWith("/")).map((p) => { const d = ws.get(p)!.data; return { path: p, data: typeof d === "string" ? enc.encode(d) : d }; });
	const a = document.createElement("a");
	a.href = URL.createObjectURL(zip(files));
	a.download = "python-files.zip";
	a.click();
};

// ---- the guest copy of the workspace (~/work) -----------------------------------------------------
const toB64 = (d: string | Uint8Array) => { const b = typeof d === "string" ? new TextEncoder().encode(d) : d; let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let guestMeta: Record<string, [number, number]> = {};
const toPush = new Set<string>();
let pushTimer = 0;
let syncing: Promise<void> = Promise.resolve();
const serial = (fn: () => Promise<void>) => (syncing = syncing.then(fn, fn));

ws.onChange = (paths, origin) => {
	if (origin === "page") { for (const p of paths) toPush.add(p); clearTimeout(pushTimer); pushTimer = window.setTimeout(() => void push(), 250); }
	folder.changed(paths);
	renderTree();
};
// ---- a folder on the student's computer (Chrome, Edge), kept in sync both ways --------------------------
const folder = new FolderSync(ws);
const note = document.querySelector<HTMLElement>(".files-note")!;
function showFolder() {
	const n = esc(folder.name);
	note.className = `files-note folder-${folder.state}`;
	note.innerHTML = {
		unsupported: `Saved in this browser as you type. Use ⤓ to keep a copy (this browser can't save to a folder; Chrome and Edge can).`,
		none: `Saved in this browser as you type. <button class="linkish" data-f="choose" title="Keep your files in a folder on this computer too (Documents, OneDrive…), in sync both ways">Also save to a folder…</button>`,
		"needs-permission": `Folder <b>${n}</b> is waiting for permission. <button class="linkish" data-f="reconnect">Reconnect</button>`,
		on: `<span class="ok">✓</span> Also saved in the folder <b>${n}</b>. <button class="linkish" data-f="stop" title="Stop saving to the folder (its files stay there)">Stop</button>${folder.error ? `<br><span class="small">${esc(folder.error)}</span>` : ""}`,
		error: `Couldn't use the folder <b>${n}</b>: ${esc(folder.error)} <button class="linkish" data-f="reconnect">Try again</button>`,
	}[folder.state];
}
note.onclick = (e) => {
	const a = (e.target as HTMLElement).dataset.f;
	if (a === "choose") void folder.choose();
	if (a === "reconnect") void folder.reconnect();
	if (a === "stop") void folder.disconnect();
};
folder.onChange = showFolder;
folder.onIncoming = (paths) => {
	for (const p of paths) {
		toPush.add(p);
		if (!ws.has(p) && open.includes(p)) closeFile(p);
		else if (ws.has(p) && !p.endsWith("/")) { editor.replace(p, ws.text(p)); editor2.replace(p, ws.text(p)); }
	}
	clearTimeout(pushTimer);
	pushTimer = window.setTimeout(() => void push(), 250);
	renderTree();
};

function push(): Promise<void> {
	return serial(async () => {
		if (!vm || !toPush.size) return;
		const batch: Record<string, string | null> = {};
		for (const p of toPush) batch[p] = ws.has(p) ? (p.endsWith("/") ? "" : toB64(ws.get(p)!.data)) : null;
		toPush.clear();
		const r = await vm.exec("python3", ["/opt/ide/sync.py", "put"], { input: JSON.stringify(batch) });
		if (r.exitCode === 0) guestMeta = JSON.parse(r.stdout);
	});
}
/** Take what programs and the shell changed in ~/work. */
function pull(): Promise<void> {
	return serial(async () => {
		if (!vm) return;
		const r = await vm.exec("python3", ["/opt/ide/sync.py", "list"]);
		if (r.exitCode !== 0) return;
		const now: Record<string, [number, number]> = JSON.parse(r.stdout);
		const changed = Object.keys(now).filter((p) => !toPush.has(p) && (!guestMeta[p] || guestMeta[p][0] !== now[p][0] || guestMeta[p][1] !== now[p][1]));
		const removed = Object.keys(guestMeta).filter((p) => !(p in now) && !toPush.has(p) && ws.has(p));
		const files = changed.filter((p) => !p.endsWith("/"));
		if (files.length) {
			const g = await vm.exec("python3", ["/opt/ide/sync.py", "get", ...files]);
			const data: Record<string, string | null> = JSON.parse(g.stdout || "{}");
			for (const [p, b64] of Object.entries(data)) {
				if (b64 === null) continue;
				const bytes = fromB64(b64);
				const value = isText(p) ? new TextDecoder().decode(bytes) : bytes;
				const cur = ws.get(p)?.data;
				if (typeof cur === "string" && cur === value) continue;
				await ws.write(p, value, "guest");
				editor.replace(p, ws.text(p));
				editor2.replace(p, ws.text(p));
			}
		}
		for (const p of changed.filter((p) => p.endsWith("/") && !ws.has(p))) await ws.write(p, "", "guest");
		for (const p of removed) { await ws.remove(p, "guest"); if (open.includes(p)) closeFile(p); }
		guestMeta = now;
	});
}
let lastActivity = 0;
terms.onActivity = () => { lastActivity = Date.now(); setTimeout(() => { void pull(); void packages.check(); }, 600); };
setInterval(() => { if (vm && !running && Date.now() - lastActivity < 120000 && document.visibilityState === "visible") void pull(); }, 3000);

// ---- ruff: checks as you type, and Format -----------------------------------------------------------
const FRIENDLY: Record<string, (m: string) => string> = {
	F821: (m) => m.replace(/Undefined name `(.+)`/, "$1 isn't defined (yet): check the spelling, or give it a value before this line"),
	F401: (m) => m.replace(/`(.+)` imported but unused.*/, "$1 is imported but never used"),
	F841: (m) => m.replace(/Local variable `(.+)` is assigned to but never used/, "$1 gets a value but is never used"),
	F811: (m) => m.replace(/Redefinition of unused `(.+)` from line (\d+).*/, "$1 is defined again here (first on line $2), and the first one was never used"),
	E711: () => "Compare with None using `is None` (or `is not None`)",
	E712: () => "No need to compare with True/False: write `if x:` or `if not x:`",
	F632: () => "Use == to compare values (is checks whether two things are the very same object)",
};
async function ruffCheck(path: string, text: string) {
	if (!vm) return null;
	const r = await vm.exec("ruff", ["check", "--output-format=json", "--no-cache", "--select", "E9,F,E711,E712,W605", "--stdin-filename", path, "-"], { input: text, cwd: WORK });
	let found: Array<{ code: string | null; message: string; location: { row: number; column: number }; end_location: { row: number; column: number } }>;
	try { found = JSON.parse(r.stdout || "[]"); } catch { return null; }
	return found.map((d) => {
		const code = d.code ?? "syntax";
		const message = (FRIENDLY[code]?.(d.message) ?? d.message).replace(/`/g, "");
		const warn = /^(F401|F841|F811|E711|E712|W605)$/.test(code);
		return { code, message, row: d.location.row, col: d.location.column, endRow: d.end_location.row, endCol: d.end_location.column, severity: (warn ? "warning" : "error") as "warning" | "error" };
	});
}
async function format() {
	if (!vm || !active?.endsWith(".py")) return;
	const before = editor.text();
	const r = await vm.exec("ruff", ["format", "--no-cache", "--stdin-filename", active, "-"], { input: before, cwd: WORK });
	if (r.exitCode !== 0) { toast("Can't format yet: fix the syntax error first (it's underlined in red)."); return; }
	if (r.stdout !== before) { editor.setText(r.stdout); toast("Formatted"); } else toast("Already tidy");
}
$("format").onclick = () => void format();

// ---- Run, Stop, Step ------------------------------------------------------------------------------------
let running: Pty | null = null;
let stoppedByUser = false;
let lastRun: string | null = null;
const target = () => (active?.endsWith(".py") ? active : lastRun && ws.has(lastRun) ? lastRun : null);
function updateTarget() {
	const t = target();
	$("target").textContent = t ? t : "";
	$("run").title = t ? `Run ${t} (F5)` : "Open a .py file to run it";
}
function setRunning(pty: Pty | null) {
	running = pty;
	$<HTMLButtonElement>("stop").disabled = !pty;
	$("status").className = pty ? "running" : vm ? "ready" : "";
	$("status").querySelector(".txt")!.textContent = pty ? "Running…" : vm ? "Ready" : "Starting Python…";
}

let starting = false;
async function run(mode: "run" | "step") {
	if (starting) return; // a second request while one is starting (a double press)
	starting = true;
	try { await startRun(mode); } finally { starting = false; }
}
async function startRun(mode: "run" | "step") {
	const path = target();
	if (!vm) { toast("Python is still starting…"); return; }
	if (!path) { toast("Open a .py file first."); return; }
	if (running) { await stop(); }
	flushEditor();
	clearTimeout(pushTimer);
	await push();
	hideError();
	editor.markError(null);
	editor.markStep(null);
	lastRun = path;
	stoppedByUser = false;
	terms.clearOutput();
	terms.show("output");
	if (!wm.isOpen("terminal") || phone.matches) wm.show("terminal");
	terms.print(`\x1b[2m${mode === "step" ? "Recording" : "Running"} ${path}\x1b[0m\r\n`);
	const abs = `${WORK}/${path}`;
	const dir = abs.slice(0, abs.lastIndexOf("/"));
	const args = mode === "step" ? ["-u", "/opt/ide/pytrace.py", abs, "/tmp/ide-trace.json"] : ["-u", "/opt/ide/run.py", abs];
	const { cols, rows } = terms.outputSize();
	const pty = await vm.spawn("python3", args, { cwd: dir, cols, rows, env: { TERM: "xterm-256color", IDE_TURTLE_PORT: String(TURTLE_PORT), PYTHONUNBUFFERED: "1", DISPLAY: ":0", SDL_AUDIODRIVER: "dummy", SDL_FRAMEBUFFER_ACCELERATION: "0", PYGAME_HIDE_SUPPORT_PROMPT: "1" } });
	terms.connect(pty);
	setRunning(pty);
	terms.focus();
	void finishRun(pty, mode);
}
async function finishRun(pty: Pty, mode: "run" | "step") {
	const machine = vm!;
	const t0 = performance.now();
	await pty.ended.catch(() => {});
	const code = pty.exitCode ?? -1;
	if (running === pty) setRunning(null);
	const secs = ((performance.now() - t0) / 1000).toFixed(1);
	if (stoppedByUser) terms.print(`\r\n\x1b[33m■ Stopped\x1b[0m\r\n`);
	else if (code === 0) terms.print(`\r\n\x1b[2m\x1b[32m✔\x1b[0m\x1b[2m Finished in ${secs} s\x1b[0m\r\n`);
	else terms.print(`\r\n\x1b[31m✘ The program stopped with an error\x1b[0m\x1b[2m (exit code ${code})\x1b[0m\r\n`);
	if (mode === "step") {
		const tr = await machine.exec("cat", ["/tmp/ide-trace.json"]);
		try {
			const trace = JSON.parse(tr.stdout) as Trace;
			stepper.load(trace);
			wm.show("step");
			if (trace.error && !stoppedByUser) showError({ ...trace.error });
		} catch { toast("The recording couldn't be read."); }
	} else if (code !== 0 && !stoppedByUser) {
		const e = await machine.exec("cat", ["/tmp/ide-error.json"]);
		try { showError(JSON.parse(e.stdout)); } catch { /* no error file: killed, or exit(n) */ }
	}
	void pull();
}
async function stop() {
	const p = running;
	if (!p) return;
	stoppedByUser = true;
	p.kill("INT");
	const t = setTimeout(() => p.kill("KILL"), 1200);
	await p.ended.catch(() => {});
	clearTimeout(t);
}
$("run").onclick = () => void run("run");
$("step").onclick = () => void run("step");
$("stop").onclick = () => void stop();
// The IDE's keys work wherever the focus is (the terminals keep keys they handle to themselves,
// so catch these on the way down), and don't also reach the program.
addEventListener("keydown", (e) => {
	let handled = true;
	if (e.key === "F5" && e.shiftKey) void stop();
	else if (e.key === "F5") void run("run");
	else if (e.key === "F6") void run("step");
	else if ((e.ctrlKey || e.metaKey) && e.key === "s") { flushEditor(); toast("Your files save by themselves as you type."); }
	else handled = false;
	if (handled) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true });
stepper.onStep = (file, line) => { if (ws.has(file)) { if (active !== file) openFile(file); editor.markStep(line); } };

// ---- the error card -----------------------------------------------------------------------------------
const card = $("error-card");
function showError(err: PyError) {
	if (err.type === "KeyboardInterrupt") return;
	const help = explain(err);
	const where = err.file && err.line ? `line ${err.line}${err.file !== active ? ` of ${err.file}` : ""}` : "";
	card.innerHTML = `
		<div class="head"><h3>${esc(help.title)}</h3><span class="where">${esc(where)}</span></div>
		<div class="raw">${esc(err.type)}${err.message ? ": " + esc(err.message) : ""}</div>
		<p>${esc(help.what)}</p>
		${help.tips.length ? `<ul>${help.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
		<div class="acts">${err.line ? `<button class="btn small" data-a="go">Show the line</button>` : ""}<button class="btn ghost small" data-a="close">Close</button></div>`;
	card.hidden = false;
	card.onclick = (e) => {
		const a = (e.target as HTMLElement).dataset.a;
		if (a === "close") hideError();
		if (a === "go" && err.file && err.line) { openFile(err.file); editor.markError(err.line); }
	};
	if (err.file && err.line && ws.has(err.file)) { openFile(err.file); editor.markError(err.line); }
}
function hideError() { card.hidden = true; }

// ---- boot ------------------------------------------------------------------------------------------------
function status(text: string, cls = "") {
	$("status").className = cls;
	$("status").querySelector(".txt")!.textContent = text;
}
async function boot() {
	const support = await checkSupport();
	if (!support.ok) {
		status("This browser can't run Python here", "error");
		toast("Python needs a recent browser: Chrome or Edge 137+, Firefox 153+ or Safari 27+.", 15000);
		return;
	}
	status("Downloading Python…");
	const res = await fetch(new URL("disk/data.kwsparse.gz", document.baseURI));
	const total = Number(res.headers.get("content-length")) || 0;
	const reader = res.body!.getReader();
	const chunks: Uint8Array[] = [];
	let got = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value); got += value.length;
		if (total) status(`Downloading Python… ${Math.round((100 * got) / total)}%`);
	}
	const template = new Uint8Array(got);
	let at = 0;
	for (const c of chunks) { template.set(c, at); at += c.length; }
	status("Starting Linux…");
	try {
		vm = await createKernel({
			distro: new URL("distros/alpine.erofs", document.baseURI).href,
			disks: [{ kind: "data", template, name: "pyide", mode: "snapshot", size: 2 << 30 }],
			memoryMiB: 1536,
			shm: true, // tkinter windows: wland reads their pixels from guest memory
			// pip: PyPI through this page (net.ts); the rest through a relay, when one is on (internet.ts)
			net: fetchRoutes(internet.backend, pypiRoutes()),
		});
	} catch (e) {
		status("Python didn't start", "error");
		toast(`Python didn't start: ${e}. Try reloading the page.`, 15000);
		return;
	}
	void vm.exited.then(() => { vm = undefined; status("Python stopped: reload the page", "error"); });
	vm.vsock!.listen(TURTLE_PORT, (conn) => void turtle.serve(conn.readable));
	terms.attach(vm);
	void desktop.attach(vm).catch((e) => console.error("windows:", e));
	// Put the whole workspace into ~/work.
	for (const p of ws.paths()) toPush.add(p);
	await push();
	const v = await vm.exec("python3", ["--version"]);
	helpPane.querySelector("#py-version")!.textContent = v.stdout.trim().replace("Python ", "");
	for (const id of ["run", "step", "format"]) $<HTMLButtonElement>(id).disabled = false;
	setRunning(null);
	if (terms.active !== "output") terms.show(terms.active);
	void packages.attach(vm);
}

// ---- start -------------------------------------------------------------------------------------------------
applyTheme();
applySize();
await ws.load();
open = (prefs.open ?? []).filter((p) => ws.has(p));
const first = prefs.active && ws.has(prefs.active) ? prefs.active : open[0] ?? ws.paths().find((p) => p.endsWith(".py"));
if (first) openFile(first);
renderTree();
showSplit();
showFolder();
void folder.restore().catch(() => {});
// Ask the browser not to clear this site's storage when space runs low.
void navigator.storage?.persist?.().catch(() => {});
void boot();
addEventListener("pagehide", flushEditor);

(window as unknown as { ide: unknown }).ide = { ws, editor, editor2, folder, terms, turtle, stepper, desktop, packages, run, stop, pull, get vm() { return vm; }, get running() { return running; } };
