// Build the IDE's Linux disk: Alpine + Python 3 + ruff + the IDE's helpers
// (guest/), then export it as the gzipped kwsparse template the page boots from.
//
//   deno run -A build-disk.ts          # build/data.img → site/public/disk/data.kwsparse.gz
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import {
	bundledBoot, createImageFromKwsparse, createKernel, directBackend, encodeKwsparse, fetchDistro,
	loadKernelModule, nodeFs, openDisk,
} from "unkernel/node";

const IMG = "build/data.img";
const OUT = "site/public/disk/data.kwsparse.gz";
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

rmSync(IMG, { force: true });
mkdirSync("build", { recursive: true });
const mod = await loadKernelModule(readFileSync("node_modules/unkernel/dist/unkernel.wasm"));
await createImageFromKwsparse(IMG, bundledBoot(mod).datadisk!);

const vm = await createKernel({
	distro: await fetchDistro("alpine"),
	disks: [await openDisk(IMG)],
	memoryMiB: 2048,
	net: directBackend(),
	mounts: { "/host": { fs: nodeFs("."), readOnly: true } },
});
log("booted");

async function sh(label: string, script: string, user = "root") {
	const s = Date.now();
	const r = await vm.exec("sh", ["-c", "set -e\n" + script], { user, signal: AbortSignal.timeout(1_800_000) });
	log(`${label}: exit ${r.exitCode} (${((Date.now() - s) / 1000).toFixed(0)}s)`);
	const tail = (r.stdout + r.stderr).trim().split("\n").slice(r.exitCode ? -40 : -8).join("\n");
	if (tail) console.log(tail.replace(/^/gm, "    "));
	if (r.exitCode !== 0) { await vm.stop(); Deno.exit(1); }
}

await sh("packages", `
grep -q /community /etc/apk/repositories || { m=$(grep -m1 '/main$' /etc/apk/repositories); echo "\${m%/main}/community" >> /etc/apk/repositories; }
apk update -q
apk add -q --no-progress python3 ruff
python3 --version; ruff --version`);

await sh("IDE helpers", `
mkdir -p /opt/ide
for f in run.py pytrace.py sync.py; do install -m 644 /host/guest/$f /opt/ide/$f; done
# Our turtle (draws in the IDE's Turtle panel) replaces the standard library's, which needs Tk.
lib=$(python3 -c 'import sysconfig; print(sysconfig.get_paths()["stdlib"])')
install -m 644 /host/guest/turtle.py "$lib/turtle.py"
rm -rf "$lib/turtledemo" "$lib/idlelib" "$lib/tkinter" "$lib/ensurepip" "$lib/test" "$lib"/__pycache__/turtle.*
python3 -m compileall -q "$lib/turtle.py" /opt/ide
mkdir -p /home/user/work && chown user:user /home/user/work
cat > /etc/profile.d/zz-ide.sh <<'EOF'
# The IDE's terminals start in the workspace.
[ "$(id -u)" = 1000 ] && [ -d "$HOME/work" ] && [ "$PWD" = "$HOME" ] && cd "$HOME/work"
alias python=python3
EOF
python3 -c 'import turtle; print("turtle:", turtle.__file__)'`);

await sh("tidy", `
rm -rf /var/cache/apk/* /root/.cache /tmp/*
sync
dd if=/dev/zero of=/data/.zero bs=1M 2>/dev/null || true
sync; rm -f /data/.zero; sync
df -h /data | tail -1`);

await vm.sync();
await vm.stop();

const size = statSync(IMG).size;
const fd = openSync(IMG, "r");
const blocks: Array<[number, Uint8Array]> = [];
const buf = new Uint8Array(4096);
for (let i = 0; i < size / 4096; i++) {
	readSync(fd, buf, 0, 4096, i * 4096);
	if (buf.some((b) => b !== 0)) blocks.push([i, buf.slice()]);
}
closeSync(fd);
const raw = encodeKwsparse({ size, blockSize: 4096, blocks });
mkdirSync("site/public/disk", { recursive: true });
const gz = gzipSync(raw, { level: 9 });
writeFileSync(OUT, gz);
log(`exported ${OUT}: ${(raw.length / 1048576).toFixed(0)} MiB raw, ${(gz.length / 1048576).toFixed(1)} MiB gzipped`);
if (!existsSync(OUT)) Deno.exit(1);
Deno.exit(0);
