// 极简 ZIP 打包器（仅存储，无压缩）：用于把多张 CSV 合成一个离线 zip，零依赖。
export interface ZipEntry {
  name: string;
  data: Uint8Array | string;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function utf8Bytes(text: string): Uint8Array {
  const enc = (globalThis as any).TextEncoder;
  if (typeof enc === 'function') return new enc().encode(text);
  const escaped = unescape(encodeURIComponent(text));
  const out = new Uint8Array(escaped.length);
  for (let i = 0; i < escaped.length; i++) out[i] = escaped.charCodeAt(i) & 0xff;
  return out;
}

function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  const day = ((year - 1980) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  return { time, date: day };
}

class Writer {
  private chunks: Uint8Array[] = [];
  length = 0;

  bytes(arr: Uint8Array): void {
    this.chunks.push(arr);
    this.length += arr.length;
  }

  u16(v: number): void {
    this.bytes(new Uint8Array([v & 0xff, (v >>> 8) & 0xff]));
  }

  u32(v: number): void {
    this.bytes(new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]));
  }

  concat(): Uint8Array {
    const out = new Uint8Array(this.length);
    let offset = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      out.set(this.chunks[i], offset);
      offset += this.chunks[i].length;
    }
    return out;
  }
}

export function buildZip(entries: ZipEntry[], now: Date = new Date()): Uint8Array {
  const out = new Writer();
  const dt = dosDateTime(now);
  const central = new Writer();
  const prepared = entries.map(entry => {
    const data = typeof entry.data === 'string' ? utf8Bytes(entry.data) : entry.data;
    const nameBytes = utf8Bytes(entry.name);
    return { nameBytes, data, crc: crc32(data) };
  });
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i];
    const offset = out.length;
    out.u32(0x04034b50);
    out.u16(20);
    out.u16(0x0800); // UTF-8 文件名
    out.u16(0); // 存储，不压缩
    out.u16(dt.time);
    out.u16(dt.date);
    out.u32(p.crc);
    out.u32(p.data.length);
    out.u32(p.data.length);
    out.u16(p.nameBytes.length);
    out.u16(0);
    out.bytes(p.nameBytes);
    out.bytes(p.data);

    central.u32(0x02014b50);
    central.u16(20);
    central.u16(20);
    central.u16(0x0800);
    central.u16(0);
    central.u16(dt.time);
    central.u16(dt.date);
    central.u32(p.crc);
    central.u32(p.data.length);
    central.u32(p.data.length);
    central.u16(p.nameBytes.length);
    central.u16(0);
    central.u16(0);
    central.u16(0);
    central.u16(0);
    central.u32(0);
    central.u32(offset);
    central.bytes(p.nameBytes);
  }
  const cdOffset = out.length;
  out.bytes(central.concat());
  out.u32(0x06054b50);
  out.u16(0);
  out.u16(0);
  out.u16(prepared.length);
  out.u16(prepared.length);
  out.u32(central.length);
  out.u32(cdOffset);
  out.u16(0);
  return out.concat();
}
