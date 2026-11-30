// Runs every example in site/src/pkgdocs.ts on the built disk: installs the
// packages from PyPI (through the page's routes), then runs each example as
// the Run button would. Examples that need the internet use a Wisp relay
// (RELAY, default ws://127.0.0.1:5001/; they're skipped when none answers).
// Window examples run against wland's headless desktop: they pass when their
// window opens.
//
//   deno run -A test/pkgdocs.test.ts
import { createKernel, fetchDistro, fetchRoutes, openDisk, wispBackend } from "unkernel/node";
import type { ShmFile } from "unkernel";
import { createHeadless } from "wland/headless";
import { pypiRoutes } from "../site/src/net.ts";
import { DOCS } from "../site/src/pkgdocs.ts";

const RELAY = Deno.env.get("RELAY") ?? "ws://127.0.0.1:5001/";
const relayUp = await new Promise<boolean>((res) => {
	try {
		const ws = new WebSocket(RELAY);
		const t = setTimeout(() => { ws.close(); res(false); }, 3000);
		ws.onopen = () => { clearTimeout(t); ws.close(); res(true); };
		ws.onerror = () => { clearTimeout(t); res(false); };
	} catch { res(false); }
});
console.log(relayUp ? `relay: ${RELAY}` : `no relay at ${RELAY}: internet examples are skipped`);

const vm = await createKernel({
	distro: await fetchDistro("alpine"),
	disks: [await openDisk("build/data.img", { snapshot: true })],
	memoryMiB: 2048,
	shm: true,
	// The site's apk repository (matplotlib, pygame) from the build output, as the page would fetch it.
	net: fetchRoutes(relayUp ? wispBackend(RELAY) : undefined, pypiRoutes((u, init) => (String(u).startsWith("file:") ? fetch(u) : fetch(u, init)), new URL("../site/public/apk/", import.meta.url).href)),
});
const hl = await createHeadless({
	link: vm.vsock!.listen(7000),
	buffers: {
		open: (h: { id: number }) => vm.shm!.openId(h.id),
		read: (f: ShmFile, offset: number, dst: Uint8Array) => { dst.set(f.readSync(offset, dst.length)); },
		close: (f: ShmFile) => { void f.close(); },
	},
	width: 1000, height: 700,
} as never);
void vm.exec("sh", ["-c", "ide-desktop > /tmp/desktop.log 2>&1"]);

const sh = async (cmd: string, input?: string, ms = 300_000) => {
	const r = await vm.exec("sh", ["-c", cmd], { input, signal: AbortSignal.timeout(ms) });
	return { code: r.exitCode, out: (r.stdout + r.stderr).trim() };
};

const t0 = Date.now();
const inst = await sh(`pip install ${DOCS.filter((d) => !Deno.env.get("ONLY") || Deno.env.get("ONLY")!.split(",").includes(d.name)).map((d) => d.name).join(" ")} 2>&1 | grep -v "^ *[+-] \|^Resolved\|^Prepared\|^Downloading\|^ Downloading\|^Installed" | head -30`, undefined, 900_000);
console.log(`installed in ${((Date.now() - t0) / 1000).toFixed(0)} s (exit ${inst.code}):\n${inst.out}`);

let failed = 0, skipped = 0, passed = 0;
const ONLY = Deno.env.get("ONLY");
for (const d of DOCS) {
	if (ONLY && !ONLY.split(",").includes(d.name)) continue;
	for (const ex of d.examples) {
		const label = `${d.name}/${ex.file}`;
		if (ex.net && !relayUp) { skipped++; console.log(`- ${label} (needs internet)`); continue; }
		const dir = `/home/user/work/examples/${d.name}`;
		await sh(`mkdir -p ${dir} && cat > ${dir}/${ex.file}`, ex.code);
		const s = Date.now();
		let ok: boolean, detail: string;
		if (ex.keys) {
			// An interactive one: run it on a terminal and type the answers.
			const pty = await vm.spawn("python3", ["/opt/ide/run.py", `${dir}/${ex.file}`], { cwd: dir, cols: 100, rows: 30, env: { TERM: "xterm-256color" } });
			let screen = "";
			void pty.output.pipeTo(new WritableStream({ write: (b) => { screen += new TextDecoder().decode(b); } })).catch(() => {});
			await new Promise((r) => setTimeout(r, 4000));
			for (const k of ex.keys) { await pty.write(new TextEncoder().encode(k)).catch(() => {}); await new Promise((r) => setTimeout(r, 1500)); }
			const timer = setTimeout(() => pty.kill("KILL"), 30000);
			await pty.ended.catch(() => {});
			clearTimeout(timer);
			const text = screen.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").replace(/\r/g, "");
			ok = pty.exitCode === 0; detail = text.trim().split("\n").filter(Boolean).slice(-2).join(" | ").slice(0, 160);
		} else if (ex.gui && !/matplotlib/.test(ex.code)) {
			// A window program: it passes when its window opens.
			const before = hl.windows().length;
			const run = sh(`cd ${dir} && DISPLAY=:0 SDL_AUDIODRIVER=dummy SDL_FRAMEBUFFER_ACCELERATION=0 timeout 60 python3 /opt/ide/run.py ${ex.file} 2>&1`, undefined, 90_000);
			let opened = false;
			for (let i = 0; i < 120 && !opened; i++) { await new Promise((r) => setTimeout(r, 500)); opened = hl.windows().length > before; }
			await sh(`pkill -f ${ex.file}; true`);
			const r = await run;
			ok = opened; detail = opened ? `window "${hl.windows()[0]?.title ?? ""}"` : r.out.split("\n").slice(-3).join(" | ");
			for (let i = 0; i < 20 && hl.windows().length > before; i++) await new Promise((r) => setTimeout(r, 250));
		} else {
			// MPLBACKEND=Agg: plt.show() returns at once (in the workbench it opens a window).
			const r = await sh(`cd ${dir} && MPLBACKEND=Agg timeout 240 python3 /opt/ide/run.py ${ex.file} 2>&1`, undefined, 300_000);
			ok = r.code === 0; detail = r.out.split("\n").filter(Boolean).slice(ok ? 0 : -4, ok ? 2 : undefined).join(" | ").slice(0, 160);
		}
		console.log(`${ok ? "✓" : "✗"} ${label} (${((Date.now() - s) / 1000).toFixed(1)} s): ${detail}`);
		ok ? passed++ : failed++;
	}
}
await vm.stop();
console.log(`${passed} passed, ${failed} failed, ${skipped} skipped`);
Deno.exit(failed ? 1 : 0);
