// The student's workspace, kept by the page in IndexedDB: it survives reloads,
// updates of the IDE and of its Linux disk. Paths are relative ("main.py",
// "data/notes.txt"); a key ending in "/" is a folder (kept even when empty).

export interface Entry { path: string; data: string | Uint8Array; mtime: number }

const DB = "python-ide", STORE = "files";

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "path" });
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export class Workspace {
	private db!: IDBDatabase;
	private files = new Map<string, Entry>();
	/** Called after any change, with the paths that changed (removed ones included). */
	onChange: (paths: string[], origin: "page" | "guest") => void = () => {};

	async load() {
		this.db = await open();
		const all = await new Promise<Entry[]>((resolve, reject) => {
			const r = this.db.transaction(STORE).objectStore(STORE).getAll();
			r.onsuccess = () => resolve(r.result as Entry[]);
			r.onerror = () => reject(r.error);
		});
		for (const e of all) this.files.set(e.path, e);
		if (!this.files.size) {
			await this.write("main.py", "# Your program goes here. Press Run (F5) to run it.\n\nname = input(\"What's your name? \")\nprint(f\"Hello, {name}!\")\n");
		}
	}

	private persist(entries: Entry[], removed: string[]) {
		const tx = this.db.transaction(STORE, "readwrite");
		const s = tx.objectStore(STORE);
		for (const e of entries) s.put(e);
		for (const p of removed) s.delete(p);
	}

	paths(): string[] { return [...this.files.keys()].sort(); }
	has(path: string) { return this.files.has(path); }
	get(path: string): Entry | undefined { return this.files.get(path); }
	text(path: string): string {
		const d = this.files.get(path)?.data;
		return d === undefined ? "" : typeof d === "string" ? d : new TextDecoder().decode(d);
	}

	async write(path: string, data: string | Uint8Array, origin: "page" | "guest" = "page") {
		const e: Entry = { path, data, mtime: Date.now() };
		this.files.set(path, e);
		// Its folders exist too.
		const dirs: Entry[] = [];
		for (let i = path.indexOf("/"); i > 0; i = path.indexOf("/", i + 1)) {
			const d = path.slice(0, i + 1);
			if (!this.files.has(d)) { const de = { path: d, data: "", mtime: Date.now() }; this.files.set(d, de); dirs.push(de); }
		}
		this.persist([e, ...dirs], []);
		this.onChange([path, ...dirs.map((d) => d.path)], origin);
	}

	async mkdir(path: string) {
		if (!path.endsWith("/")) path += "/";
		await this.write(path, "");
	}

	/** Remove a file, or a folder and everything in it. */
	async remove(path: string, origin: "page" | "guest" = "page") {
		const gone = [...this.files.keys()].filter((p) => p === path || (path.endsWith("/") && p.startsWith(path)));
		for (const p of gone) this.files.delete(p);
		this.persist([], gone);
		this.onChange(gone, origin);
		return gone;
	}

	async rename(from: string, to: string) {
		const moves = [...this.files.values()].filter((e) => e.path === from || (from.endsWith("/") && e.path.startsWith(from)));
		const moved = moves.map((e) => ({ ...e, path: to + e.path.slice(from.length), mtime: Date.now() }));
		for (const e of moves) this.files.delete(e.path);
		for (const e of moved) this.files.set(e.path, e);
		this.persist(moved, moves.map((e) => e.path));
		this.onChange([...moves.map((e) => e.path), ...moved.map((e) => e.path)], "page");
		return moved.map((e) => e.path);
	}
}

export const isText = (path: string) => /\.(py|txt|md|csv|json|tsv|html?|css|js|ts|ya?ml|toml|ini|cfg|log|xml|svg|sh)$/i.test(path) || !/\.[a-z0-9]+$/i.test(path.split("/").pop()!);
