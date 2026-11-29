// The Packages panel: pip install / uninstall from PyPI (through the page; see
// net.ts), and the list of what's installed. Packages go to ~/.local in the VM,
// which starts fresh on each visit, so the list is kept in this browser and put
// back after boot (the files come from the browser's cache, so that's quick).
import type { KernelHandle } from "unkernel";

interface Pkg { name: string; version: string }
const KEY = "pyide:packages";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const SITE = "$(python3 -c 'import site; print(site.getusersitepackages())')";
// What's in ~/.local, as pip list --user --format=json would say (pip itself takes seconds to start here).
const LIST = "import importlib.metadata as m, json, site; print(json.dumps([{'name': d.name, 'version': d.version} for d in m.distributions(path=[site.getusersitepackages()])]))";

export class Packages {
	readonly el: HTMLElement;
	private vm?: KernelHandle;
	private pkgs: Pkg[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
	private busy = false;
	private stamp = "";
	private input: HTMLInputElement;
	private list: HTMLElement;
	private log: HTMLElement;
	/** pip is busy, or done. */
	onBusy: (busy: boolean) => void = () => {};

	constructor() {
		this.el = document.createElement("div");
		this.el.className = "packages pane";
		this.el.innerHTML = `
			<h3>Install a package</h3>
			<form class="pkg-form"><input class="field" placeholder="e.g. requests, numpy, rich" spellcheck="false" autocomplete="off" aria-label="Package name"><button class="btn primary small">Install</button></form>
			<p class="small">From <a href="https://pypi.org" target="_blank" rel="noopener">PyPI</a>, like <code>pip install</code> (you can also type that in the Shell). Packages written in pure Python all work; ones with compiled parts need a <i>musllinux aarch64</i> build on PyPI (numpy, pillow and many others have one).</p>
			<pre class="pkg-log" hidden></pre>
			<h3>Installed</h3>
			<div class="pkg-list"></div>
			<p class="small">Kept in this browser and put back each time the page opens.</p>`;
		this.input = this.el.querySelector("input")!;
		this.list = this.el.querySelector(".pkg-list")!;
		this.log = this.el.querySelector(".pkg-log")!;
		this.el.querySelector("form")!.onsubmit = (e) => { e.preventDefault(); void this.install(this.input.value); };
		this.list.onclick = (e) => {
			const name = (e.target as HTMLElement).closest<HTMLElement>("[data-rm]")?.dataset.rm;
			if (name) void this.uninstall(name);
		};
		this.render();
	}

	private save() { localStorage.setItem(KEY, JSON.stringify(this.pkgs)); }

	private render(note = "") {
		this.list.innerHTML = note ? `<p class="small">${esc(note)}</p>` : this.pkgs.length
			? this.pkgs.map((p) => `<div class="pkg"><b>${esc(p.name)}</b><span class="ver">${esc(p.version)}</span><span class="spacer"></span><button class="btn ghost small" data-rm="${esc(p.name)}" title="Uninstall ${esc(p.name)}" ${this.busy ? "disabled" : ""}>Remove</button></div>`).join("")
			: `<p class="small">None yet: just the standard library.</p>`;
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

	async uninstall(name: string) {
		if (this.busy || !this.vm) return;
		await this.pip(["uninstall", "-y", name], `Removing ${name}`);
	}

	/** Read what's installed in ~/.local (after pip ran, here or in the Shell). */
	async refresh() {
		if (!this.vm) return;
		const r = await this.vm.exec("python3", ["-c", LIST]);
		if (r.exitCode !== 0) return;
		this.pkgs = (JSON.parse(r.stdout || "[]") as Pkg[]).sort((a, b) => a.name.localeCompare(b.name));
		this.save();
		this.stamp = await this.siteStamp();
		this.render();
	}

	private async siteStamp() {
		const r = await this.vm!.exec("sh", ["-c", `stat -c %Y "${SITE}" 2>/dev/null; ls "${SITE}" 2>/dev/null | wc -l`]);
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
		this.setBusy(true, `Putting back your packages (${this.pkgs.map((p) => p.name).join(", ")})…`);
		const r = await vm.exec("pip", ["install", "--no-deps", "-q", ...want], { signal: AbortSignal.timeout(600_000) }).catch((e) => ({ exitCode: 1, stdout: "", stderr: String(e) }));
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
