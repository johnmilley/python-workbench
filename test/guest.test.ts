// Headless checks of the IDE's guest side, on the built disk:
// sync.py, run.py (errors), pytrace.py (steps, input()), turtle over vsock, ruff.
//
//   deno run -A test/guest.test.ts
import { createKernel, fetchDistro, openDisk } from "unkernel/node";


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

await vm.stop();
console.log(failed ? `FAILED: ${failed}` : "PASSED");
Deno.exit(failed ? 1 : 0);
