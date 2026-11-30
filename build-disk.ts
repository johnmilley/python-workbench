// Build the IDE's Linux disk: Alpine + Python 3 + ruff + pip + tkinter (on
// Xwayland, shown in the page by wland) + the IDE's helpers (guest/), then
// export it as the gzipped kwsparse template the page boots from.
// Needs build/wlandr (npm run prepare-inputs).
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
// Alpine's builds of packages PyPI has none for here (no musllinux aarch64 wheels), served by the site
// itself as a small apk repository; guest/pip.sh installs them when asked for (site/src/net.ts: apk.lab).
const EXTRAS = "site/public/apk";
const EXTRA_PKGS = ["py3-matplotlib", "py3-pygame"];
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

rmSync(IMG, { force: true });
rmSync(EXTRAS, { recursive: true, force: true });
mkdirSync(EXTRAS, { recursive: true });
mkdirSync("build", { recursive: true });
const mod = await loadKernelModule(readFileSync("node_modules/unkernel/dist/unkernel.wasm"));
await createImageFromKwsparse(IMG, bundledBoot(mod).datadisk!);

const vm = await createKernel({
	distro: await fetchDistro("alpine"),
	disks: [await openDisk(IMG)],
	memoryMiB: 2048,
	net: directBackend(),
	mounts: { "/host": { fs: nodeFs("."), readOnly: true }, "/out": { fs: nodeFs(EXTRAS) } },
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
apk add -q --no-progress python3 ruff py3-pip python3-tkinter xwayland xwayland-satellite xkeyboard-config font-dejavu uv \
	curl mandoc man-pages less coreutils findutils grep sed coreutils-doc findutils-doc grep-doc sed-doc less-doc mandoc-doc
apk add -q --no-progress --virtual .build build-base   # for the libgallium stub; removed in "slim"
python3 --version; ruff --version; pip --version`);

// Xwayland links libgbm/libepoxy, which pull in Mesa's libgallium and LLVM (~200 MB). Tk draws
// through shm in software, so swap libgallium for a stub that defines the same symbols (musl
// resolves every symbol at load; they're never called) and drop LLVM and the GPU drivers.
await sh("slim", `
g=$(ls /usr/lib/libgallium-*.so 2>/dev/null | head -1)
if [ -n "$g" ] && [ "$(stat -c %s "$g")" -gt 1000000 ]; then
	users=$(scanelf -nqR /usr/lib /usr/bin 2>/dev/null | grep "$(basename "$g")" | awk '{print $2}' | grep -v "^$g$")
	need=$(for u in $users; do nm -D --undefined-only "$u" | awk '{print $NF}'; done | sed 's/@.*//' | sort -u)
	readelf --dyn-syms -W "$g" | grep ' TLS ' | awk '{print $NF}' | sed 's/@.*//' | sort -u > /tmp/gtls
	nm -D --defined-only -S "$g" | sed 's/@.*//' > /tmp/gsyms
	echo "$need" | grep -v '^$' | while read -r sym; do
		line=$(grep -m1 " $sym$" /tmp/gsyms) || continue
		set -- $line
		if [ $# -eq 4 ]; then size=$(printf %d "0x$2"); type=$3; else size=8; type=$2; fi
		[ "$size" -gt 0 ] || size=8
		if grep -qx "$sym" /tmp/gtls; then echo "__thread char $sym[$size];"
		else case $type in T|t|W|w|i) echo "void $sym(void) {}" ;; *) echo "char $sym[$size];" ;; esac; fi
	done > /tmp/gstub.c
	echo "stub: $(wc -l < /tmp/gstub.c) symbols for: $users"
	gcc -shared -fPIC -O1 -o /tmp/gstub.so /tmp/gstub.c -Wl,-soname,"$(basename "$g")"
	gname=$g
fi
for p in llvm22-libs mesa-dri-gallium spirv-tools; do
	apk info -e "$p" >/dev/null 2>&1 || continue
	apk info -qL "$p" 2>/dev/null | while read -r f; do if [ -n "$f" ]; then rm -f "/$f"; fi; done || true
done
[ -n "\${gname:-}" ] && install -m 755 /tmp/gstub.so "$gname"
rm -rf /usr/lib/dri /usr/lib/gbm /usr/lib/xorg/modules
apk del -q .build
find /usr/share/fonts -name '*.ttf' ! -name 'DejaVuSans.ttf' ! -name 'DejaVuSans-Bold.ttf' ! -name 'DejaVuSansMono.ttf' ! -name 'DejaVuSansMono-Bold.ttf' -delete
rm -rf /usr/share/doc /usr/share/locale /usr/include /usr/share/hwdata
# Everything tkinter on Xwayland loads must still have its libraries.
missing=$(for f in /usr/bin/Xwayland /usr/bin/xwayland-satellite /usr/lib/libtk8.6.so /usr/lib/python3*/lib-dynload/_tkinter*.so; do ldd "$f" 2>&1 | grep 'not found' | grep -v 'symbol not found' | sed "s|^|$f: |"; done | sort -u)
# ...and every symbol (a Python extension's Py* symbols come from python3 itself, so only the rest).
missing="$missing$(for f in /usr/bin/Xwayland /usr/bin/xwayland-satellite /usr/lib/libtk8.6.so; do ldd "$f" 2>&1 | grep 'symbol not found' | sed "s|^|$f: |"; done | sort -u)"
[ -z "$missing" ] || { echo "MISSING LIBRARIES:"; echo "$missing"; exit 1; }
du -sh /usr/lib /usr/share 2>/dev/null`);

await sh("IDE helpers", `
mkdir -p /opt/ide
for f in run.py pytrace.py sync.py idechoose.py; do install -m 644 /host/guest/$f /opt/ide/$f; done
# Our turtle draws in the IDE's Turtle panel; Run puts it ahead of Python's own (on Tk) unless
# the program needs Tk (guest/idechoose.py).
mkdir -p /opt/ide/lite && install -m 644 /host/guest/turtle.py /opt/ide/lite/turtle.py
install -m 755 /host/guest/ide-desktop.sh /usr/local/bin/ide-desktop
# pip install/uninstall through uv (guest/pip.sh); python3 -m pip is still pip.
install -m 755 /host/guest/pip.sh /usr/local/bin/pip
ln -sf pip /usr/local/bin/pip3
install -m 755 /host/build/wlandr /usr/local/bin/wlandr
lib=$(python3 -c 'import sysconfig; print(sysconfig.get_paths()["stdlib"])')
rm -rf "$lib/idlelib" "$lib/ensurepip" "$lib/test" "$lib/tkinter/test" "$lib/turtledemo"
python3 -m compileall -q /opt/ide
rm -rf /usr/share/man/man2 /usr/share/man/man3 /usr/share/man/man3type /usr/share/man/man3const /usr/share/man/man2type   # C programming pages
makewhatis /usr/share/man 2>/dev/null || true   # man -k / apropos
# pip: packages come from PyPI through the page (site/src/net.ts): the index at http://pypi.lab,
# its file links rewritten to http://files.lab, so no TLS inside. Installs go to ~/.local.
rm -f "$lib"/EXTERNALLY-MANAGED
cat > /etc/pip.conf <<'EOF'
[global]
index-url = http://pypi.lab/simple/
trusted-host = pypi.lab files.lab
disable-pip-version-check = true
no-cache-dir = true
timeout = 60
EOF
mkdir -p /home/user/work && chown user:user /home/user/work
cat > /etc/profile.d/zz-ide.sh <<'EOF'
# The IDE's terminals start in the workspace.
[ "$(id -u)" = 1000 ] && [ -d "$HOME/work" ] && [ "$PWD" = "$HOME" ] && cd "$HOME/work"
alias python=python3
export DISPLAY=:0
export SDL_AUDIODRIVER=dummy   # no sound device here: pygame stays quiet
export SDL_FRAMEBUFFER_ACCELERATION=0   # SDL draws windows in software (no GL here)
export PYGAME_HIDE_SUPPORT_PROMPT=1
EOF
python3 -c 'import turtle, tkinter; print("turtle:", turtle.__file__, "tk", tkinter.TkVersion)'; command -v pip; uv --version; man -w ls printf`);

await sh("extras", `
mkdir -p /tmp/extras && cd /tmp/extras
apk fetch -q -R ${EXTRA_PKGS.join(" ")}
# Only what the disk doesn't have already.
inst=$(apk info -q | sort)
for f in *.apk; do name=$(echo "$f" | sed -E 's/-[0-9][^-]*-r[0-9]+\\.apk$//'); if echo "$inst" | grep -qx "$name"; then rm "$f"; fi; done
apk index -q --allow-untrusted -o APKINDEX.tar.gz *.apk 2>/dev/null
mkdir -p /out/aarch64 && cp *.apk APKINDEX.tar.gz /out/aarch64/
echo "$(ls *.apk | wc -l) packages, $(du -sh . | cut -f1)"
cd / && rm -rf /tmp/extras`, "root");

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
