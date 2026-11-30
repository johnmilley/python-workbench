// Keep the workspace in a folder on the student's computer as well (Chrome and
// Edge: the File System Access API), e.g. Documents or OneDrive on a school
// Windows machine, so work survives a cleared browser or a wiped profile.
// Two-way: changes here are written to the folder; changes in the folder
// (another editor, a file copied in) are read back every few seconds. When a
// file differs on both sides, the newer one wins. The folder is remembered;
// the browser asks again for permission on each visit (one click).
import type { Workspace } from "./store.ts";
import { isText } from "./store.ts";

type Dir = FileSystemDirectoryHandle;
const DB = "python-ide-folder", STORE = "handles";
const SKIP = /^(\.|__pycache__$|node_modules$|venv$|\.venv$)/;
const MAX_FILES = 2000, MAX_BYTES = 20 << 20;

function db(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const r = indexedDB.open(DB, 1);
		r.onupgradeneeded = () => r.result.createObjectStore(STORE);
		r.onsuccess = () => resolve(r.result);
		r.onerror = () => reject(r.error);
	});
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
	const d = await db();
	return new Promise((resolve, reject) => {
		const r = fn(d.transaction(STORE, mode).objectStore(STORE));
		r.onsuccess = () => resolve(r.result as T);
		r.onerror = () => reject(r.error);
	});
}

/** A cheap fingerprint of file contents, to tell whether a side really changed. */
function sig(data: string | Uint8Array): string {
	const b = typeof data === "string" ? new TextEncoder().encode(data) : data;
	let h = 2166136261;
	for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619);
	return `${b.length}:${(h >>> 0).toString(36)}`;
}

export type FolderState = "unsupported" | "none" | "needs-permission" | "on" | "error";

export class FolderSync {
	state: FolderState = "showDirectoryPicker" in window ? "none" : "unsupported";
	name = "";
	error = "";
	private dir: Dir | null = null;
	/** What each side last agreed on: path -> {sig, mtime on disk}. */
	private known = new Map<string, { sig: string; disk: number }>();
	private pending = new Set<string>();
	private timer = 0;
	private polling = 0;
	private busy: Promise<void> = Promise.resolve();
	onChange: () => void = () => {};
	/** Files the folder changed (the page updates open editors, Linux's copy). */
	onIncoming: (paths: string[]) => void = () => {};

	constructor(private ws: Workspace) {}

	/** On load: a folder from an earlier visit, if any. */
	async restore() {
		if (this.state === "unsupported") return;
		const h = await idb<Dir | undefined>("readonly", (s) => s.get("dir")).catch(() => undefined);
		if (!h) return;
		this.dir = h;
		this.name = h.name;
		const p = await h.queryPermission({ mode: "readwrite" });
		if (p === "granted") await this.start(false);
		else this.set("needs-permission");
	}

	/** Pick a folder (a click). */
	async choose() {
		let h: Dir;
		try { h = await window.showDirectoryPicker({ id: "python-workbench", mode: "readwrite", startIn: "documents" }); } catch { return; }
		await this.use(h);
	}

	/** Sync with this folder from now on (choose() picks it; the tests pass one of their own). */
	async use(h: Dir) {
		this.dir = h;
		this.name = h.name;
		await idb("readwrite", (s) => s.put(h, "dir"));
		this.known.clear();
		await this.start(true);
	}

	/** Permission again, for a remembered folder (a click). */
	async reconnect() {
		if (!this.dir) return this.choose();
		const p = await this.dir.requestPermission({ mode: "readwrite" }).catch(() => "denied" as PermissionState);
		if (p === "granted") await this.start(false);
		else this.set("needs-permission");
	}

	async disconnect() {
		clearInterval(this.polling);
		this.dir = null;
		this.known.clear();
		await idb("readwrite", (s) => s.delete("dir")).catch(() => {});
		this.set("none");
	}

	/** The workspace changed: write those paths to the folder (soon). */
	changed(paths: string[]) {
		if (this.state !== "on") return;
		for (const p of paths) this.pending.add(p);
		clearTimeout(this.timer);
		this.timer = window.setTimeout(() => this.serial(() => this.flush()), 400);
	}

	private serial(fn: () => Promise<void>) { this.busy = this.busy.then(fn, fn).catch((e) => this.fail(e)); return this.busy; }
	private set(s: FolderState, error = "") { this.state = s; this.error = error; this.onChange(); }
	private fail(e: unknown) { this.set("error", String((e as Error)?.message ?? e)); }

	private async start(first: boolean) {
		await this.serial(async () => {
			const disk = await this.scan();
			let toDisk = 0, fromDisk = 0;
			const incoming: string[] = [];
			// Folders and files only on one side, or different on both (the newer wins).
			for (const [p, f] of disk) {
				if (p.endsWith("/")) { if (!this.ws.has(p)) { await this.ws.write(p, "", "guest"); incoming.push(p); } continue; }
				const e = this.ws.get(p);
				const data = await read(f.file);
				const s = sig(data);
				if (!e) { await this.ws.write(p, data, "guest"); incoming.push(p); fromDisk++; }
				else if (sig(e.data) !== s) {
					const k = this.known.get(p);
					// Known since last time: whichever side moved on wins; new to us: the newer.
					const diskNewer = k ? k.disk !== f.file.lastModified && k.sig === sig(e.data) : f.file.lastModified > e.mtime;
					if (diskNewer) { await this.ws.write(p, data, "guest"); incoming.push(p); fromDisk++; }
					else { await this.writeFile(p, e.data); toDisk++; continue; }
				}
				this.known.set(p, { sig: s, disk: f.file.lastModified });
			}
			for (const p of this.ws.paths()) {
				if (disk.has(p)) continue;
				const e = this.ws.get(p)!;
				if (p.endsWith("/")) await this.mkdirs(p);
				else { await this.writeFile(p, e.data); toDisk++; }
			}
			if (incoming.length) this.onIncoming(incoming);
			this.set("on");
			if (first && (toDisk || fromDisk)) this.error = `${toDisk} file${toDisk === 1 ? "" : "s"} saved to the folder${fromDisk ? `, ${fromDisk} taken from it` : ""}.`;
			this.onChange();
		});
		clearInterval(this.polling);
		this.polling = window.setInterval(() => { if (document.visibilityState === "visible" && this.state === "on") void this.serial(() => this.poll()); }, 4000);
	}

	/** Every file and folder under the folder (skipping hidden ones and caches). */
	private async scan(): Promise<Map<string, { file: File }>> {
		const out = new Map<string, { file: File }>();
		let n = 0;
		const walk = async (d: Dir, prefix: string) => {
			for await (const [name, h] of d.entries()) {
				if (SKIP.test(name) || n > MAX_FILES) continue;
				const p = prefix + name;
				if (h.kind === "directory") { out.set(p + "/", { file: new File([], name) }); await walk(h as Dir, p + "/"); }
				else { const file = await (h as FileSystemFileHandle).getFile(); if (file.size <= MAX_BYTES) { out.set(p, { file }); n++; } }
			}
		};
		await walk(this.dir!, "");
		return out;
	}

	/** Changes made in the folder since we last looked. */
	private async poll() {
		const disk = await this.scan();
		const incoming: string[] = [];
		for (const [p, f] of disk) {
			if (p.endsWith("/")) { if (!this.ws.has(p) && !this.known.has(p)) { this.known.set(p, { sig: "", disk: 0 }); await this.ws.write(p, "", "guest"); incoming.push(p); } continue; }
			const k = this.known.get(p);
			if (k && k.disk === f.file.lastModified) continue;
			const data = await read(f.file);
			const s = sig(data);
			this.known.set(p, { sig: s, disk: f.file.lastModified });
			const e = this.ws.get(p);
			if (e && sig(e.data) === s) continue;
			await this.ws.write(p, data, "guest");
			incoming.push(p);
		}
		// Gone from the folder (and we had it there): gone here too.
		for (const p of [...this.known.keys()]) {
			if (disk.has(p) || this.pending.has(p)) continue;
			this.known.delete(p);
			if (this.ws.has(p)) { await this.ws.remove(p, "guest"); incoming.push(p); }
		}
		if (incoming.length) this.onIncoming(incoming);
	}

	private async flush() {
		const paths = [...this.pending].sort();
		this.pending.clear();
		for (const p of paths) {
			const e = this.ws.get(p);
			if (!e) { await this.removePath(p); continue; }
			if (p.endsWith("/")) { await this.mkdirs(p); this.known.set(p, { sig: "", disk: 0 }); continue; }
			const k = this.known.get(p);
			if (k && k.sig === sig(e.data)) continue;
			await this.writeFile(p, e.data);
		}
	}

	private async mkdirs(path: string): Promise<Dir> {
		let d = this.dir!;
		for (const part of path.split("/").filter(Boolean)) d = await d.getDirectoryHandle(part, { create: true });
		return d;
	}

	private async writeFile(path: string, data: string | Uint8Array) {
		const i = path.lastIndexOf("/");
		const d = i < 0 ? this.dir! : await this.mkdirs(path.slice(0, i + 1));
		const fh = await d.getFileHandle(path.slice(i + 1), { create: true });
		const w = await fh.createWritable();
		await w.write(typeof data === "string" ? data : new Blob([data as BlobPart]));
		await w.close();
		this.known.set(path, { sig: sig(data), disk: (await fh.getFile()).lastModified });
	}

	private async removePath(path: string) {
		const clean = path.replace(/\/$/, "");
		const i = clean.lastIndexOf("/");
		try {
			const d = i < 0 ? this.dir! : await this.mkdirs(clean.slice(0, i + 1));
			await d.removeEntry(clean.slice(i + 1), { recursive: true });
		} catch { /* already gone */ }
		for (const k of [...this.known.keys()]) if (k === path || (path.endsWith("/") && k.startsWith(path))) this.known.delete(k);
	}
}

async function read(file: File): Promise<string | Uint8Array> {
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (!isText(file.name)) return bytes;
	try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return bytes; }
}
