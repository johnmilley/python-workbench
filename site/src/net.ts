// The guest's only network: PyPI, for pip. /etc/pip.conf points pip at
// http://pypi.lab/simple/; the page fetch()es https://pypi.org/simple/… (PyPI
// allows cross-origin requests) and rewrites the file links to http://files.lab/…,
// which it fetches from files.pythonhosted.org. Files there never change, so they
// are kept in the browser's cache: reinstalling a package on the next visit is
// quick, and works offline. Plain HTTP inside the VM, so pip needs no certificates.
// Pure TS (no DOM needed), so the headless test uses the same routes.
import type { FetchRoute } from "unkernel";

const FILES = "https://files.pythonhosted.org";
const CACHE = "pyide-pypi-files";

async function cached(url: string, fetcher: typeof fetch): Promise<Response> {
	const cache = typeof caches !== "undefined" && /^https?:/.test(url) ? await caches.open(CACHE).catch(() => null) : null;
	const hit = await cache?.match(url).catch(() => undefined);
	if (hit) return hit;
	const res = await fetcher(url);
	if (res.ok && cache) await cache.put(url, res.clone()).catch(() => {});
	return res;
}

/** @param apkBase where the site's apk repository is (build-disk.ts: site/public/apk/). */
export function pypiRoutes(fetcher: typeof fetch = fetch, apkBase = typeof document !== "undefined" ? new URL("apk/", document.baseURI).href : ""): Record<string, FetchRoute> {
	const fail = (e: unknown) => new Response(`couldn't reach PyPI: ${e}\n`, { status: 502 });
	return {
		"pypi.lab": async (req: Request) => {
			const url = new URL(req.url);
			if (!url.pathname.startsWith("/simple/")) return new Response("only /simple/\n", { status: 404 });
			try {
				const res = await fetcher(`https://pypi.org${url.pathname}`, { headers: { accept: req.headers.get("accept") ?? "text/html" } });
				const type = res.headers.get("content-type") ?? "text/html";
				const body = (await res.text()).replaceAll(FILES + "/", "http://files.lab/");
				return new Response(body, { status: res.status, headers: { "content-type": type } });
			} catch (e) { return fail(e); }
		},
		// Alpine packages PyPI has no build of here (matplotlib, pygame), from this site.
		"apk.lab": async (req: Request) => {
			// One folder (aarch64/) holds them all; apk asks for architecture-independent ones under noarch/.
			const path = "aarch64/" + new URL(req.url).pathname.split("/").pop();
			if (!apkBase || path.includes("..")) return new Response("not here\n", { status: 404 });
			try {
				const url = new URL(path, apkBase).href;
				const res = path.endsWith("APKINDEX.tar.gz") ? await fetcher(url, { cache: "no-cache" }) : await cached(url, fetcher);
				return new Response(req.method === "HEAD" ? null : await res.arrayBuffer(), { status: res.status, headers: { "content-type": "application/octet-stream" } });
			} catch (e) { return fail(e); }
		},
		"files.lab": async (req: Request) => {
			const url = new URL(req.url);
			try {
				const res = await cached(FILES + url.pathname, fetcher);
				return new Response(req.method === "HEAD" ? null : await res.arrayBuffer(), { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/octet-stream" } });
			} catch (e) { return fail(e); }
		},
	};
}
