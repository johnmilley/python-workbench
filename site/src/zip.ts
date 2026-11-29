// A tiny zip writer (stored, no compression): "Download all" for the workspace.
const table = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function zip(files: Array<{ path: string; data: Uint8Array }>): Blob {
	const parts: BlobPart[] = [];
	const central: Uint8Array[] = [];
	let offset = 0;
	const enc = new TextEncoder();
	const d = new Date();
	const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
	const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
	for (const f of files) {
		const name = enc.encode(f.path);
		const crc = crc32(f.data);
		const local = new DataView(new ArrayBuffer(30));
		local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
		local.setUint16(10, time, true); local.setUint16(12, date, true);
		local.setUint32(14, crc, true); local.setUint32(18, f.data.length, true); local.setUint32(22, f.data.length, true);
		local.setUint16(26, name.length, true);
		parts.push(local.buffer, name, f.data as BlobPart);
		const cen = new DataView(new ArrayBuffer(46));
		cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
		cen.setUint16(12, time, true); cen.setUint16(14, date, true);
		cen.setUint32(16, crc, true); cen.setUint32(20, f.data.length, true); cen.setUint32(24, f.data.length, true);
		cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
		central.push(new Uint8Array(cen.buffer), name);
		offset += 30 + name.length + f.data.length;
	}
	const size = central.reduce((n, c) => n + c.length, 0);
	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
	end.setUint32(12, size, true); end.setUint32(16, offset, true);
	return new Blob([...parts, ...(central as BlobPart[]), end.buffer], { type: "application/zip" });
}
