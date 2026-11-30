// The Packages panel: pip install / uninstall from PyPI (through the page; see
// net.ts), and the list of what's installed. Packages go to ~/.local in the VM,
// which starts fresh on each visit, so the list is kept in this browser and put
// back after boot (the files come from the browser's cache, so that's quick).
import type { KernelHandle } from "unkernel";
import { DOCS, GROUPS, docFor, groupOf, norm } from "./pkgdocs.ts";

interface Pkg { name: string; version: string; alpine?: boolean; requires?: string[] }
const KEY = "pyide:packages";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const SITE = "$(python3 -c 'import site; print(site.getusersitepackages())')";
// What's in ~/.local, as pip list --user --format=json would say (pip itself takes seconds to start here).
// ...and the packages from Alpine that guest/pip.sh installs for ones PyPI has no build of here, what each
// needs, and which were asked for by name (guest/pip.sh keeps that list).
const REQ = "/home/user/.local/share/ide-requested";
const LIST = `
import importlib.metadata as m, json, re, site
n = lambda s: re.sub(r"[-_.]+", "-", s).lower()
def needs(d):
    return [n(re.split(r"[ ;<>=!~\\[(]", r, maxsplit=1)[0]) for r in (d.requires or []) if "extra ==" not in r]
out = [{"name": d.name, "version": d.version, "requires": needs(d)} for d in m.distributions(path=[site.getusersitepackages()])]
have = {n(p["name"]) for p in out}
for name in ("matplotlib", "pygame"):
    if name not in have:
        try: out.append({"name": name, "version": m.version(name), "alpine": True, "requires": []})
        except m.PackageNotFoundError: pass
try: requested = open("${REQ}").read().split()
except OSError: requested = []
print(json.dumps({"pkgs": out, "requested": requested}))`;

export class Packages {
	readonly el: HTMLElement;
	private vm?: KernelHandle;
	private pkgs: Pkg[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
	/** Asked for by name (the rest is what they needed). */
	private requested: string[] = JSON.parse(localStorage.getItem(KEY + ":requested") ?? "[]");
	private busy = false;
	private stamp = "";
	private input: HTMLInputElement;
	private list: HTMLElement;
	private log: HTMLElement;
	private main: HTMLElement;
	private doc: HTMLElement;
	/** pip is busy, or done. */
	onBusy: (busy: boolean) => void = () => {};
	/** "Open in editor" on an example: make the file and open it. */
	onExample: (path: string, code: string) => void = () => {};

	constructor() {
		this.el = document.createElement("div");
		this.el.className = "packages";
		this.el.innerHTML = `<div class="pkg-main pane">
			<h3>Install a package</h3>
			<form class="pkg-form"><input class="field" placeholder="e.g. requests, numpy, rich" spellcheck="false" autocomplete="off" aria-label="Package name"><button class="btn primary small">Install</button></form>
			<p class="small">From <a href="https://pypi.org" target="_blank" rel="noopener">PyPI</a>, like <code>pip install</code> (you can also type that in the Shell). Packages written in pure Python all work; ones with compiled parts need a <i>musllinux aarch64</i> build on PyPI (numpy, pillow and many others have one).</p>
			<pre class="pkg-log" hidden></pre>
			<h3>Installed</h3>
			<div class="pkg-list"></div>
			<p class="small">Kept in this browser and put back each time the page opens. <b>Docs</b> opens a short guide with examples.</p>
			<h3>Packages with a guide</h3>
			<div class="pkg-suggest"></div></div>
			<div class="pkg-doc pane" hidden></div>`;
		this.main = this.el.querySelector(".pkg-main")!;
		this.doc = this.el.querySelector(".pkg-doc")!;
		this.input = this.el.querySelector("input")!;
		this.list = this.el.querySelector(".pkg-list")!;
		this.log = this.el.querySelector(".pkg-log")!;
		this.el.querySelector("form")!.onsubmit = (e) => { e.preventDefault(); void this.install(this.input.value); };
		this.main.onclick = (e) => {
			const t = e.target as HTMLElement;
			const rm = t.closest<HTMLElement>("[data-rm]")?.dataset.rm;
			if (rm) void this.uninstall(rm);
			const docs = t.closest<HTMLElement>("[data-doc]")?.dataset.doc;
			if (docs) this.showDoc(docs);
			const add = t.closest<HTMLElement>("[data-add]")?.dataset.add;
			if (add && !this.busy && this.vm) void this.install(add);
		};
		this.render();
	}

	private save() { localStorage.setItem(KEY, JSON.stringify(this.pkgs)); localStorage.setItem(KEY + ":requested", JSON.stringify(this.requested)); }

	/** The packages asked for by name (or that nothing else needs), each with what it needs that nothing
	 *  else listed brought in. */
	private tree(): Array<{ pkg: Pkg; deps: Pkg[] }> {
		const by = new Map(this.pkgs.map((p) => [norm(p.name), p]));
		const neededBy = new Set(this.pkgs.flatMap((p) => p.requires ?? []).filter((r) => by.has(r)));
		const req = new Set(this.requested);
		const tops = this.pkgs.filter((p) => req.has(norm(p.name)) || !neededBy.has(norm(p.name)));
		const topSet = new Set(tops.map((p) => norm(p.name)));
		const claimed = new Set<string>();
		return tops.map((pkg) => {
			const deps: Pkg[] = [];
			const walk = (name: string) => {
				for (const r of by.get(name)?.requires ?? []) {
					if (!by.has(r) || topSet.has(r) || claimed.has(r)) continue;
					claimed.add(r);
					deps.push(by.get(r)!);
					walk(r);
				}
			};
			walk(norm(pkg.name));
			return { pkg, deps: deps.sort((a, b) => a.name.localeCompare(b.name)) };
		});
	}

	private render(note = "") {
		const row = ({ pkg: p, deps }: { pkg: Pkg; deps: Pkg[] }) => `<div class="pkg"><b>${esc(p.name)}</b><span class="ver">${esc(p.version)}</span>${p.alpine ? `<span class="tag" title="PyPI has no build of it for this system: it comes from Alpine Linux">Alpine</span>` : ""}<span class="spacer"></span>${docFor(p.name) ? `<button class="btn small" data-doc="${esc(p.name)}" title="What it does, with examples">Docs</button>` : ""}<button class="btn ghost small" data-rm="${esc(p.name)}" title="Uninstall ${esc(p.name)}${deps.length ? ` and the ${deps.length} package${deps.length === 1 ? "" : "s"} it needs` : ""}" ${this.busy ? "disabled" : ""}>Remove</button></div>`
			+ (deps.length ? `<div class="pkg-deps" title="Installed because ${esc(p.name)} needs them">needs ${deps.map((d) => `<span title="${esc(d.name)} ${esc(d.version)}">${esc(d.name)}</span>`).join(", ")}</div>` : "");
		const tree = this.tree();
		const groups = new Map<string, typeof tree>();
		for (const t of tree.sort((a, b) => a.pkg.name.localeCompare(b.pkg.name))) {
			const g = groupOf(t.pkg.name) ?? "Other";
			groups.set(g, [...(groups.get(g) ?? []), t]);
		}
		const order = [...GROUPS.map((g) => g.title), "Other"].filter((g) => groups.has(g));
		this.list.innerHTML = note ? `<p class="small">${esc(note)}</p>` : tree.length
			? order.map((g) => `<div class="pkg-group">${order.length > 1 || g !== "Other" ? `<h4>${esc(g)}</h4>` : ""}${groups.get(g)!.map(row).join("")}</div>`).join("")
			: `<p class="small">None yet: just the standard library.</p>`;
		const have = new Set(this.pkgs.map((p) => norm(p.name)));
		const dis = this.busy || !this.vm ? "disabled" : "";
		const left = GROUPS.map((g) => ({ ...g, names: g.names.filter((n) => !have.has(n)) })).filter((g) => g.names.length);
		this.el.querySelector(".pkg-suggest")!.innerHTML = left.length
			? `<p class="small">Click one to install it and see its guide.</p>` + left.map((g) => `<div class="chip-group"><span class="chip-title">${esc(g.title)}</span><div class="chips">${g.names.map((n) => { const d = docFor(n)!; return `<button class="chip" data-add="${esc(d.name)}" title="${esc(d.what.replace(/<[^>]+>/g, ""))}" ${dis}>${esc(d.name)}</button>`; }).join("")}</div></div>`).join("")
			: `<p class="small">All of them are installed.</p>`;
		this.el.querySelector<HTMLButtonElement>("form button")!.disabled = this.busy || !this.vm;
	}

	private setBusy(b: boolean, what = "") {
		this.busy = b;
		this.onBusy(b);
		this.render(b ? what : "");
	}

	private async pip(args: string[], label: string): Promise<{ ok: boolean; out: string }> {
		this.log.hidden = false;
		this.log.className = "pkg-log";
		this.log.textContent = `${label}…`;
		this.setBusy(true, `${label}…`);
		try {
			const r = await this.vm!.exec("pip", args, { signal: AbortSignal.timeout(600_000) });
			const out = (r.stdout + r.stderr).trim();
			this.log.className = "pkg-log " + (r.exitCode === 0 ? "ok" : "bad");
			this.log.textContent = friendly(out, r.exitCode === 0) || (r.exitCode === 0 ? "Done." : `pip stopped with exit code ${r.exitCode}`);
			return { ok: r.exitCode === 0, out };
		} catch (e) {
			this.log.className = "pkg-log bad";
			this.log.textContent = String(e);
			return { ok: false, out: String(e) };
		} finally {
			await this.refresh();
			this.setBusy(false);
		}
	}

	async install(spec: string) {
		const names = spec.trim().replace(/^pip3?\s+install\s+/, "").split(/[\s,]+/).filter(Boolean);
		if (!names.length || this.busy || !this.vm) return;
		const { ok } = await this.pip(["install", ...names], `Installing ${names.join(", ")}`);
		if (ok) this.input.value = "";
	}

	/** Remove a package, and what it needed that nothing else still needs. */
	async uninstall(name: string) {
		if (this.busy || !this.vm) return;
		const tree = this.tree();
		const me = tree.find((t) => norm(t.pkg.name) === norm(name));
		const keep = new Set(tree.filter((t) => t !== me).flatMap((t) => [norm(t.pkg.name), ...t.deps.map((d) => norm(d.name))]));
		const deps = (me?.deps ?? []).map((d) => d.name).filter((d) => !keep.has(norm(d)));
		await this.pip(["uninstall", "-y", name, ...deps], `Removing ${name}${deps.length ? ` and ${deps.length} package${deps.length === 1 ? "" : "s"} it needed` : ""}`);
	}

	/** Read what's installed in ~/.local (after pip ran, here or in the Shell). */
	async refresh() {
		if (!this.vm) return;
		const r = await this.vm.exec("python3", ["-c", LIST]);
		if (r.exitCode !== 0) return;
		const got = JSON.parse(r.stdout || "{}") as { pkgs: Pkg[]; requested: string[] };
		this.pkgs = got.pkgs.sort((a, b) => a.name.localeCompare(b.name));
		this.requested = got.requested;
		this.save();
		this.stamp = await this.siteStamp();
		this.render();
	}

	private async siteStamp() {
		const r = await this.vm!.exec("sh", ["-c", `stat -c %Y "${SITE}" 2>/dev/null; ls "${SITE}" 2>/dev/null | wc -l; apk info -e py3-matplotlib py3-pygame 2>/dev/null`]);
		return r.stdout.trim();
	}

	/** After typing in the Shell: did pip change ~/.local? Cheap when it didn't. */
	async check() {
		if (!this.vm || this.busy) return;
		if ((await this.siteStamp()) !== this.stamp) await this.refresh();
	}

	/** After boot: put back the packages installed on earlier visits. */
	async attach(vm: KernelHandle) {
		this.vm = vm;
		if (!this.pkgs.length) { this.stamp = await this.siteStamp(); this.render(); return; }
		const want = this.pkgs.map((p) => `${p.name}==${p.version}`);
		await vm.exec("sh", ["-c", `mkdir -p "$(dirname ${REQ})" && cat > ${REQ}`], { input: this.requested.join("\n") + "\n" }).catch(() => {});
		this.setBusy(true, `Putting back your packages (${this.pkgs.map((p) => p.name).join(", ")})…`);
		const r = await vm.exec("pip", ["install", "--no-deps", "-q", ...want], { env: { IDE_NO_RECORD: "1" }, signal: AbortSignal.timeout(600_000) }).catch((e) => ({ exitCode: 1, stdout: "", stderr: String(e) }));
		if (r.exitCode !== 0) {
			this.log.hidden = false;
			this.log.className = "pkg-log bad";
			this.log.textContent = "Some packages couldn't be put back (are you offline?):\n" + friendly((r.stdout + r.stderr).trim(), false);
		}
		const keep = this.pkgs;
		await this.refresh();
		// Offline: keep the remembered list rather than forgetting what didn't come back.
		if (r.exitCode !== 0) { const have = new Set(this.pkgs.map((p) => p.name)); this.pkgs = [...this.pkgs, ...keep.filter((p) => !have.has(p.name))]; this.save(); }
		this.setBusy(false);
	}

	get installing() { return this.busy; }

	/** A package's guide (installed packages only). */
	showDoc(name: string) {
		const d = docFor(name);
		const p = this.pkgs.find((x) => norm(x.name) === norm(name));
		if (!d || !p) return;
		this.doc.innerHTML = `
			<div class="doc-bar"><button class="btn small" data-back>← Packages</button><span class="spacer"></span><a href="${d.link}" target="_blank" rel="noopener">Full documentation ↗</a></div>
			<h2>${esc(d.name)} <span class="ver">${esc(p.version)}</span></h2>
			<p class="lead">${d.what}</p>
			<p class="small">In code: <code>import ${esc(d.import)}</code></p>
			<h3>How it works</h3>
			<ul>${d.how.map((h) => `<li>${h}</li>`).join("")}</ul>
			<h3>Examples</h3>
			${d.examples.map((ex, i) => `<div class="example">
				<div class="ex-head"><b>${esc(ex.title)}</b>${ex.net ? `<span class="tag" title="Turn on Internet (top bar) first">needs Internet</span>` : ""}${ex.gui ? `<span class="tag">opens a window</span>` : ""}</div>
				<pre class="ex-code">${esc(ex.code)}</pre>
				<div class="ex-acts"><button class="btn primary small" data-open="${i}" title="Make examples/${esc(d.name)}/${esc(ex.file)} and open it">Open in editor</button><button class="btn ghost small" data-copy="${i}">Copy</button><span class="path">examples/${esc(d.name)}/${esc(ex.file)}</span></div>
			</div>`).join("")}`;
		this.doc.onclick = (e) => {
			const t = e.target as HTMLElement;
			if (t.closest("[data-back]")) { this.doc.hidden = true; this.main.hidden = false; return; }
			const open = t.closest<HTMLElement>("[data-open]")?.dataset.open;
			if (open) { const ex = d.examples[+open]; this.onExample(`examples/${d.name}/${ex.file}`, ex.code); }
			const copy = t.closest<HTMLElement>("[data-copy]");
			if (copy) { void navigator.clipboard?.writeText(d.examples[+copy.dataset.copy!].code); copy.textContent = "Copied"; setTimeout(() => (copy.textContent = "Copy"), 1200); }
		};
		this.main.hidden = true;
		this.doc.hidden = false;
		this.doc.scrollTop = 0;
	}
}

/** pip's (uv's) output, shortened, with a hint for the usual problems. */
function friendly(out: string, ok: boolean): string {
	const lines = out.split("\n").filter((l) => !/^\s*$|Defaulting to user installation|WARNING: The script|is installed in '|Consider adding this directory|NOTICE|^(Resolved|Prepared|Audited|Bytecode compiled) /.test(l));
	if (ok) return lines.filter((l) => /^Successfully|already satisfied|^Installed|^Uninstalled|^ [+-] /.test(l)).slice(-8).join("\n") || lines.slice(-3).join("\n") || "Done.";
	let hint = "";
	if (/No matching distribution found|Could not find a version|not found in the package registry|was not found in the provided package locations|no wheels with a matching/.test(out)) hint = "PyPI has no package by that name, or none for this Python and system. Check the spelling (pypi.org).";
	else if (/Failed to build|subprocess-exited-with-error|error: command .* failed|Failed to download and build|build backend/.test(out)) hint = "That package has parts in C that would have to be compiled here, and there's no compiler. It works only if PyPI has a ready-made build for this system (musllinux, aarch64).";
	else if (/couldn't reach PyPI|Connection|Max retries|timed out|error sending request/i.test(out)) hint = "PyPI couldn't be reached. Are you online?";
	return (hint ? hint + "\n\n" : "") + lines.slice(-8).join("\n");
}
