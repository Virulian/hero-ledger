// Hero Ledger: pack a character into a link (and QR code), and unpack it again.
// The character rides in the part of the link after '#', which browsers never send to the website.
import { uid, normalize } from './rules.js';
import { qrMatrix, byteSeg, alnumSeg, qrSvg } from './qr.js';

export const LINK_TAG = '#c1=';
// 43 characters that are safe in a link and fit the QR code's dense capitals-only mode.
export const B43 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';

export function toB43(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      let n = bytes[i] * 256 + bytes[i + 1];
      for (let k = 0; k < 3; k++) { out += B43[n % 43]; n = Math.floor(n / 43); }
    } else {
      out += B43[bytes[i] % 43] + B43[Math.floor(bytes[i] / 43)];
    }
  }
  return out;
}
export function fromB43(text) {
  if (text.length % 3 === 1) throw new Error('bad length');
  const v = [...text].map((ch) => { const i = B43.indexOf(ch); if (i < 0) throw new Error('bad character'); return i; });
  const out = [];
  for (let i = 0; i < v.length; i += 3) {
    if (i + 2 < v.length) {
      const n = v[i] + v[i + 1] * 43 + v[i + 2] * 1849;
      if (n > 0xffff) throw new Error('bad group');
      out.push(n >> 8, n & 255);
    } else {
      const n = v[i] + v[i + 1] * 43;
      if (n > 255) throw new Error('bad group');
      out.push(n);
    }
  }
  return new Uint8Array(out);
}

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
const INNER_IDS = ['id', 'classId', 'ammoId', 'trackerId', 'buffId', 'fromFeat'];

// A trimmed copy: inner ids shortened to 1, 2, 3…, untouched skills and the save time left out.
export function compact(c) {
  const map = new Map();
  const short = (v) => { if (!map.has(v)) map.set(v, String(map.size + 1)); return map.get(v); };
  const walk = (o) => {
    if (Array.isArray(o)) return o.map(walk);
    if (!o || typeof o !== 'object') return o;
    const r = {};
    for (const [k, v] of Object.entries(o)) r[k] = INNER_IDS.includes(k) && typeof v === 'string' && v ? short(v) : walk(v);
    return r;
  };
  const { id, updated, portrait, ...rest } = c;   // pictures stay on the phone: too big for a link
  const out = walk(rest);
  out.skills = out.skills.filter((s) => s.ranks || s.cs || s.misc || s.sub);
  if (Array.isArray(out.pets)) out.pets = out.pets.map(({ portrait: _, ...p }) => ({ ...p, skills: (p.skills || []).filter((s) => s.ranks || s.cs || s.misc || s.sub) }));
  out.id = id;
  return out;
}
// Give the inner ids fresh, unique values again, keeping the links between them.
function expand(o) {
  const map = new Map();
  const fresh = (v) => { if (!map.has(v)) map.set(v, uid()); return map.get(v); };
  const walk = (x) => {
    if (Array.isArray(x)) return x.map(walk);
    if (!x || typeof x !== 'object') return x;
    const r = {};
    for (const [k, v] of Object.entries(x)) r[k] = INNER_IDS.includes(k) && typeof v === 'string' && v ? fresh(v) : walk(v);
    return r;
  };
  const { id, ...rest } = o;
  return { ...walk(rest), id: id || uid() };
}

export async function pack(c) {
  const json = new TextEncoder().encode(JSON.stringify(compact(c)));
  return toB43(await pipe(json, new CompressionStream('deflate-raw')));
}
export async function unpack(text) {
  const raw = await pipe(fromB43(text.trim()), new DecompressionStream('deflate-raw'));
  const o = JSON.parse(new TextDecoder().decode(raw));
  if (!o || typeof o !== 'object' || !o.abilities) throw new Error('not a character');
  return normalize({ ...expand(o), updated: Date.now() });
}

// The link to share, and a QR code for it (null when it's too much for one code).
export async function shareLink(c, base) {
  const payload = await pack(c);
  const prefix = base + LINK_TAG;
  const M = qrMatrix([byteSeg(new TextEncoder().encode(prefix)), alnumSeg(payload)]);
  return { url: prefix + payload, payload, svg: M ? qrSvg(M, `QR code for ${c.name || 'this character'}`) : null, modules: M ? M.length : 0 };
}
// The packed text from a link or from location.hash, or null.
export function payloadFrom(text) {
  const i = String(text || '').indexOf(LINK_TAG);
  return i < 0 ? null : decodeURIComponent(text.slice(i + LINK_TAG.length)).trim();
}
