#!/usr/bin/env node
// The Alpine image for the installed unkernel version → site/public/distros/.
import { copyFileSync, mkdirSync } from "node:fs";
import { fetchDistro } from "unkernel/node";
mkdirSync("site/public/distros", { recursive: true });
copyFileSync(await fetchDistro("alpine"), "site/public/distros/alpine.erofs");
console.log("site/public/distros/alpine.erofs ready");
