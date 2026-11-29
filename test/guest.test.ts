// Headless checks of the IDE's guest side, on the built disk:
// sync.py, run.py (errors), pytrace.py (steps, input()), turtle over vsock, ruff,
// tkinter + Python's own turtle in a window (wland's headless desktop), and pip
// through the page's PyPI routes (real network).
//
//   deno run -A test/guest.test.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { createKernel, fetchDistro, fetchRoutes, openDisk } from "unkernel/node";
import type { ShmFile } from "unkernel";
import { createHeadless, encodePNG } from "wland/headless";
import { pypiRoutes } from "../site/src/net.ts";


let failed = 0;
const check = (ok: boolean, what: string, detail: unknown = "") => {
	console.log(`${ok ? "✓" : "✗"} ${what}${detail !== "" ? ": " + (typeof detail === "string" ? detail : JSON.stringify(detail)) : ""}`);
	if (!ok) failed++;
};
const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));

const vm = await createKernel({
	distro: await fetchDistro("alpine"),
	disks: [await openDisk("build/data.img", { snapshot: true })],
	memoryMiB: 1024,
	shm: true,
	net: fetchRoutes(undefined, pypiRoutes()),
});
const sh = async (cmd: string, input?: string) => {
	const r = await vm.exec("sh", ["-c", cmd], { input, signal: AbortSignal.timeout(60000) });
	return { out: r.stdout.trim(), err: r.stderr.trim(), code: r.exitCode };
};

// sync.py
const files = {
	"main.py": 'name = "Ada"\nprint("Hello,", name)\n',
	"crash.py": "def half(n):\n    return n / 0\n\nprint(half(4))\n",
	"syntax.py": "if True\n    print(1)\n",
	"steps.py": 'total = 0\nfor i in range(3):\n    total = total + i\nname = input("Name? ")\nprint("hi", name, total)\n',
	"draw.py": "import turtle\nt = turtle.Turtle()\nt.color('red')\nt.begin_fill()\nfor _ in range(4):\n    t.forward(50)\n    t.left(90)\nt.end_fill()\nturtle.done()\n",
	"lint.py": "import os\nprint(undefined_name)\nx=1+  2\n",
	"gui.py": "import tkinter as tk\nimport turtle\nroot = tk.Tk()\nroot.title('Turtle + Tk')\ntk.Label(root, text='Hello from tkinter').pack()\ncanvas = tk.Canvas(root, width=300, height=200, bg='white')\ncanvas.pack()\nt = turtle.RawTurtle(canvas)\nt.speed(0)\nt.color('blue')\nfor _ in range(4):\n    t.forward(80)\n    t.left(90)\nprint('drawn', flush=True)\nroot.mainloop()\n",
	"keys.py": "import turtle\nturtle.onkey(lambda: None, 'Up')\nturtle.listen()\n",
	"data/notes.txt": "a file in a folder\n",
};
const put = await sh("python3 /opt/ide/sync.py put", JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, b64(v)]))));
const listing = JSON.parse(put.out || "{}");
check(Object.keys(files).every((f) => f in listing), "sync put + list", Object.keys(listing).sort().join(" "));
const got = JSON.parse((await sh("python3 /opt/ide/sync.py get data/notes.txt")).out);
check(atob(got["data/notes.txt"]) === files["data/notes.txt"], "sync get");

// run.py
const ok = await sh("cd ~/work && python3 /opt/ide/run.py main.py");
check(ok.out === "Hello, Ada" && ok.code === 0, "run.py runs a program", ok.out);
const crash = await sh("cd ~/work && python3 /opt/ide/run.py crash.py; echo; cat /tmp/ide-error.json");
check(!/runpy|run\.py/.test(crash.err) && /ZeroDivisionError/.test(crash.err), "crash traceback starts at the student's code", crash.err.split("\n").slice(0, 3).join(" | "));
const err = JSON.parse(crash.out.split("\n").pop()!);
check(err.type === "ZeroDivisionError" && err.file === "crash.py" && err.line === 2, "error saved for the editor", err);
const syn = await sh("cd ~/work && python3 /opt/ide/run.py syntax.py; cat /tmp/ide-error.json");
const synErr = JSON.parse(syn.out.split("\n").pop()!);
check(synErr.type === "SyntaxError" && synErr.line === 1, "syntax error located", synErr);

// pytrace.py, with input()
const tr = await sh("cd ~/work && python3 /opt/ide/pytrace.py steps.py /tmp/t.json && cat /tmp/t.json", "Grace\n");
const trace = JSON.parse(tr.out.split("\n").pop()!);
const last = trace.steps[trace.steps.length - 1];
check(trace.steps.length > 8 && trace.output.includes("Name? Grace") && trace.output.includes("hi Grace 3"), "trace records steps and input", { steps: trace.steps.length, output: trace.output });
check(last.globals.total?.r === "3" && last.globals.name?.r === "'Grace'", "trace has variables", last.globals);

// turtle over vsock
const ops: Array<Record<string, unknown>> = [];
const listener = vm.vsock!.listen(7100, async (conn) => {
	const reader = conn.readable.pipeThrough(new TextDecoderStream()).getReader();
	let buf = "";
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		buf += value;
		let i;
		while ((i = buf.indexOf("\n")) >= 0) { ops.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); }
	}
});
const tu = await sh("cd ~/work && python3 /opt/ide/run.py draw.py");
await new Promise((r) => setTimeout(r, 500));
const kinds = ops.map((o) => o.op);
check(tu.code === 0 && kinds.filter((k) => k === "line").length === 4 && kinds.includes("end_fill") && kinds.at(-1) === "done", "turtle draws over vsock", kinds.join(","));
listener.close?.();

// ruff
const lint = await sh("cd ~/work && ruff check --output-format=json --select E9,F,E711,E712,W605 --no-cache lint.py");
const codes = JSON.parse(lint.out).map((d: { code: string }) => d.code).sort();
check(codes.includes("F401") && codes.includes("F821"), "ruff finds the unused import and the undefined name", codes);
const fmt = await sh("ruff format --no-cache --stdin-filename x.py -", "x=1+  2\n");
check(fmt.out === "x = 1 + 2", "ruff formats", fmt.out);

// Which turtle: the panel's, unless the program needs Tk.
const which = await sh(`cd ~/work && for f in draw.py gui.py keys.py; do python3 -c "import sys; sys.path.insert(0, '/opt/ide'); import idechoose; print(idechoose.choose('$PWD/'+sys.argv[1], '$PWD'))" $f; done`);
check(which.out.split("\n").join(" ") === "panel tk tk", "turtle goes to the panel unless the program needs Tk", which.out);

// tkinter + turtle in a window, through wland (headless here, the page in the browser).
const hl = await createHeadless({
	link: vm.vsock!.listen(7000),
	buffers: {
		open: (h: { id: number }) => vm.shm!.openId(h.id),
		read: (f: ShmFile, offset: number, dst: Uint8Array) => { dst.set(f.readSync(offset, dst.length)); },
		close: (f: ShmFile) => { void f.close(); },
	},
	width: 1000, height: 700,
} as never);
void vm.exec("sh", ["-c", "ide-desktop > /tmp/desktop.log 2>&1"], { user: "user" });
await new Promise((r) => setTimeout(r, 1500));
const gui = vm.exec("sh", ["-c", "cd ~/work && DISPLAY=:0 timeout 60 python3 /opt/ide/run.py gui.py"], { user: "user" });
let win;
for (let i = 0; i < 120 && !(win = hl.windows()[0]); i++) await new Promise((r) => setTimeout(r, 500));
await new Promise((r) => setTimeout(r, 2500));
check(!!win && win.width >= 300, "a tkinter window opens", win ? { title: win.title, w: win.width, h: win.height } : (await sh("cat /tmp/desktop.log")).out.slice(-600));
if (win) {
	const img = hl.screenshot();
	let blue = 0;
	for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 2] > 180 && img.data[i] < 60 && img.data[i + 1] < 60) blue++;
	check(blue > 100, "turtle draws on the tkinter canvas", `${blue} blue pixels`);
	mkdirSync("build/out", { recursive: true });
	writeFileSync("build/out/tk.png", await encodePNG(img));
}
await sh("pkill -f gui.py; true");
await gui.catch(() => {});

// pip through the page's routes (PyPI over the real network).
const pip = await vm.exec("sh", ["-c", "cd ~/work && python3 -m pip install -q art 2>&1 && python3 -c 'import art; print(art.text2art(\"hi\").strip().splitlines()[0])'"], { user: "user", signal: AbortSignal.timeout(180000) });
check(pip.exitCode === 0 && pip.stdout.trim().length > 0, "pip installs a package from PyPI", pip.stdout.trim().split("\n").slice(-3).join(" | "));
const where = { out: (await vm.exec("python3", ["-m", "pip", "list", "--user", "--format=json"], { user: "user" })).stdout };
check(/"art"/.test(where.out), "it's in the user's packages", where.out);

await vm.stop();
console.log(failed ? `FAILED: ${failed}` : "PASSED");
Deno.exit(failed ? 1 : 0);
