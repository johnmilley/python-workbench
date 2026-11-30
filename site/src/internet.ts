// Internet for programs, through a Wisp relay on the student's computer (or a
// school's server). A page can't open network connections itself; with a relay
// unkernel sends the VM's TCP connections to it over a WebSocket, so requests,
// curl, apk and git reach any site. HTTPS stays end to end (the relay sees host
// names). PyPI keeps going through the page either way (net.ts), so packages
// work without a relay.
//
// The VM's network is fixed at boot, so it gets a backend that forwards to the
// relay while one is on, and refuses connections (names don't resolve) while
// it's off: switching needs no reboot.
import { wispBackend, type NetBackend, type NetConnection, type NetConnectionEvents, type WispBackend } from "unkernel";

export const DEFAULT_RELAY = "ws://localhost:5001/";

export class Switchable implements NetBackend {
	inner: WispBackend | null = null;
	connect(addr: { host: string; port: number }, ev: NetConnectionEvents): NetConnection {
		if (this.inner) return this.inner.connect(addr, ev);
		queueMicrotask(() => ev.onClose(new Error("no internet: the relay is off")));
		return { write() {}, end() {}, destroy() {}, pause() {}, resume() {}, buffered: 0 };
	}
	udp(addr: { host: string; port: number }, ev: Parameters<NonNullable<NetBackend["udp"]>>[1]) {
		if (!this.inner) throw new Error("no internet: the relay is off");
		return this.inner.udp(addr, ev);
	}
	lookup(name: string): Promise<string[]> {
		return this.inner ? this.inner.lookup(name) : Promise.reject(new Error("no internet: the relay is off"));
	}
}

/** Can a WebSocket reach the relay? Resolves with an error message, or null. */
export function probe(url: string, ms = 4000): Promise<string | null> {
	return new Promise((resolve) => {
		let ws: WebSocket;
		try { ws = new WebSocket(url); } catch (e) { resolve(String((e as Error).message ?? e)); return; }
		const t = setTimeout(() => { ws.close(); resolve("no answer"); }, ms);
		ws.onopen = () => { clearTimeout(t); ws.close(); resolve(null); };
		ws.onerror = () => { clearTimeout(t); resolve("couldn't connect"); };
	});
}

export type NetState = "off" | "connecting" | "on" | "error";

export class Internet {
	readonly backend = new Switchable();
	state: NetState = "off";
	error = "";
	url: string = localStorage.getItem("pyide:relay") ?? DEFAULT_RELAY;
	onChange: () => void = () => {};

	/** Was it on last time? */
	get wanted() { return localStorage.getItem("pyide:relay-on") === "1"; }

	async connect(url = this.url): Promise<boolean> {
		url = url.trim();
		if (!/^wss?:\/\//.test(url)) { this.set("error", "The address starts with ws:// or wss://"); return false; }
		if (!url.endsWith("/")) url += "/";
		this.url = url;
		localStorage.setItem("pyide:relay", url);
		this.set("connecting");
		const problem = await probe(url);
		if (problem) {
			const local = /^wss?:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url) && location.hostname !== "localhost" && location.hostname !== "127.0.0.1";
			this.set("error", `Can't reach the relay at ${url}. Is it running?` + (local ? " If it is, the browser may be keeping this page from your computer: allow \"Local network access\" (or \"Apps on device\") for this site in its settings (the icon left of the address), then Connect again." : ""));
			return false;
		}
		this.backend.inner?.close();
		this.backend.inner = wispBackend(url);
		localStorage.setItem("pyide:relay-on", "1");
		this.set("on");
		return true;
	}

	off() {
		this.backend.inner?.close();
		this.backend.inner = null;
		localStorage.setItem("pyide:relay-on", "0");
		this.set("off");
	}

	private set(s: NetState, error = "") { this.state = s; this.error = error; this.onChange(); }
}
