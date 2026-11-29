#!/usr/bin/env node
// Inputs for the disk and the page:
//   site/public/distros/alpine.erofs   the Alpine image for the installed unkernel version
//   build/wlandr                       wland's relay for the guest (arm64, from the wland package):
//                                      tkinter windows (X11, through xwayland-satellite) show in the page
import { brotliDecompressSync } from "node:zlib";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fetchDistro } from "unkernel/node";
mkdirSync("site/public/distros", { recursive: true });
copyFileSync(await fetchDistro("alpine"), "site/public/distros/alpine.erofs");
console.log("site/public/distros/alpine.erofs ready");
mkdirSync("build", { recursive: true });
writeFileSync("build/wlandr", brotliDecompressSync(readFileSync("node_modules/wland/dist/wlandr-linux-arm64.br")), { mode: 0o755 });
console.log("build/wlandr ready");
