// SolidWorks (.sldprt / .sldasm) reader.
//
// SolidWorks files embed the tessellated display mesh SolidWorks itself draws on screen
// (the "DisplayLists" stream). This module unpacks the file container and decodes that mesh,
// so parts show real 3D geometry without the Parasolid kernel.
//
// Decoding logic ported from SldFile by weianweigan (https://github.com/weianweigan/sldfile),
// PolyForm Noncommercial License 1.0.0 — see THIRD_PARTY_NOTICES.md.

import * as CFB from 'cfb';
import { inflateSync, unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';

const enc = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const FACE_TESS = enc('uoTempFaceTessData_c');
const CLASS_MARKER = Uint8Array.of(0xff, 0xff, 0x01, 0x00);
const UTF16_MARKER = [0xff, 0xfe, 0xff];
const FEATURE_RECORD = Uint8Array.of(0x09, 0x80);
const COMPACT_HDR = 8, EXTENDED_HDR = 40, CH_HDR = 16;

/* --------------------------------------------------------------- containers */
function u16(b, o) { return b[o] | (b[o + 1] << 8); }
function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
function rol(v, s) { s &= 7; return ((v << s) | (v >> (8 - s))) & 0xff; }

function isOle(b) { return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0; }
function isSection(b) { return b.length > 8 && !isOle(b) && b[4] === 0 && b[5] === 0 && b[6] === 0 && b[7] === 4; }

// Newer SolidWorks files: a ZIP-shaped archive behind an 8-byte header, with rotated names/signatures.
function readSectionContainer(data) {
  const key = data[7];
  for (let end = data.length - 22; end >= 8; end--) {
    if (u32(data, end + 4) !== 0) continue;
    const cnt = u16(data, end + 8);
    if (cnt === 0 || cnt !== u16(data, end + 10)) continue;
    const size = u32(data, end + 12), offset = u32(data, end + 16);
    if (offset + 8 + size !== end || offset + 8 >= end) continue;
    try { return readSectionEntries(data, key, offset + 8, end, cnt); } catch (e) { /* keep scanning */ }
  }
  throw new Error('Unrecognized SolidWorks container');
}
function readSectionEntries(data, key, dirOff, endOff, count) {
  const out = new Map();
  let cur = dirOff;
  const cSig = u32(data, cur);
  let lSig = null;
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  for (let i = 0; i < count; i++) {
    if (cur > endOff - 46 || u32(data, cur) !== cSig) throw new Error('bad central');
    const nl = u16(data, cur + 28), ex = u16(data, cur + 30), cm = u16(data, cur + 32);
    const next = cur + 46 + nl + ex + cm;
    if (nl === 0 || next > endOff) throw new Error('bad record');
    const rel = u32(data, cur + 42), csize = u32(data, cur + 20), size = u32(data, cur + 24);
    const local = rel + 8;
    if (local > dirOff - 30) throw new Error('bad local');
    lSig = lSig ?? u32(data, local);
    if (u32(data, local) !== lSig || u32(data, local + 18) !== csize || u16(data, local + 26) !== nl) throw new Error('hdr mismatch');
    const raw = new Uint8Array(nl);
    for (let n = 0; n < nl; n++) {
      const d = rol(data[cur + 46 + n], key);
      if (d < 32) throw new Error('bad name');
      raw[n] = d;
    }
    const name = utf8.decode(raw);
    const method = u16(data, local + 8);
    const hdr = 30 + nl + u16(data, local + 28);
    const start = local + hdr;
    if (start + csize > dirOff) throw new Error('overlap');
    const comp = data.subarray(start, start + csize);
    out.set(name, { method, comp, size });
    cur = next;
  }
  // lazy extraction: only inflate the streams we need
  return {
    names: [...out.keys()],
    get(name) {
      const e = out.get(name);
      if (!e) return null;
      if (e.method === 0) return e.comp;
      if (e.method === 8) return inflateSync(e.comp, { out: new Uint8Array(e.size) });
      return null;
    },
  };
}

function readOle(data) {
  const cfb = CFB.read(data, { type: 'array' });
  const map = new Map();
  cfb.FileIndex.forEach((f, i) => {
    if (f.type !== 2 || !f.content) return;
    const full = cfb.FullPaths[i].replace(/^[^/]*\//, ''); // drop "Root Entry/"
    map.set(full, f.content instanceof Uint8Array ? f.content : Uint8Array.from(f.content));
  });
  return { names: [...map.keys()], get: (n) => map.get(n) || null };
}

function openContainer(data) {
  if (isOle(data)) return readOle(data);
  if (isSection(data)) return readSectionContainer(data);
  throw new Error('This does not look like a SolidWorks file');
}

// __ZLB streams: 24-byte prefix (GUID + sizes) followed by a zlib stream.
function unZlb(b) {
  if (!b || b.length <= 24) return null;
  const tryAt = (o) => { try { return unzlibSync(b.subarray(o)); } catch (e) { return null; } };
  let r = tryAt(24);
  if (r) return r;
  for (let i = 0; i < Math.min(128, b.length - 1); i++) {
    if (b[i] === 0x78 && [0x01, 0x5e, 0x9c, 0xda].includes(b[i + 1]) && i !== 24) { r = tryAt(i); if (r) return r; }
  }
  return null;
}

function findStream(c, suffix) {
  const lower = suffix.toLowerCase();
  const zlb = c.names.find((n) => n.toLowerCase().endsWith(lower + '__zlb'));
  if (zlb) { const d = unZlb(c.get(zlb)); if (d && d.length) return d; }
  const raw = c.names.find((n) => n.toLowerCase().endsWith(lower));
  if (raw) { const d = c.get(raw); if (d && d.length) return d; }
  return null;
}

/* ---------------------------------------------------------------- scanning */
function indexOf(h, needle, start, end) {
  const n0 = needle[0], last = Math.min(end ?? h.length, h.length) - needle.length;
  for (let i = start; i <= last; i++) {
    if (h[i] !== n0) continue;
    let ok = true;
    for (let j = 1; j < needle.length; j++) if (h[i + j] !== needle[j]) { ok = false; break; }
    if (ok) return i;
  }
  return -1;
}
function findAll(h, needle) {
  const out = [];
  let at = 0, f;
  while ((f = indexOf(h, needle, at)) >= 0) { out.push(f); at = f + 1; }
  return out;
}

function readClassIntervals(p) {
  const decls = [];
  for (const off of findAll(p, CLASS_MARKER)) {
    if (off + 6 > p.length) continue;
    const len = u16(p, off + 4);
    if (len < 1 || len > 128 || off + 6 + len > p.length) continue;
    let ok = true, name = '';
    for (let i = 0; i < len; i++) {
      const b = p[off + 6 + i];
      const isAlnum = (b >= 48 && b <= 57) || (b >= 65 && b <= 90) || (b >= 97 && b <= 122);
      if (!(isAlnum || b === 95 || b === 45)) { ok = false; break; }
      name += String.fromCharCode(b);
    }
    if (ok) decls.push({ off, name });
  }
  return decls.map((d, i) => ({
    name: d.name, classOffset: d.off, contentStart: d.off + 6 + d.name.length,
    contentEnd: i + 1 < decls.length ? decls[i + 1].off : p.length,
  }));
}

/* ------------------------------------------------------------ table parsing */
function readChannel(b, dv, at) {
  if (at + CH_HDR > b.length) return null;
  const itemSize = dv.getUint32(at, true), kind = dv.getUint32(at + 4, true), flags = dv.getUint32(at + 8, true), count = dv.getUint32(at + 12, true);
  const start = at + CH_HDR, end = start + itemSize * count;
  if (end > b.length || end < start) return null;
  return { itemSize, kind, flags, count, start, end };
}
function readVecs(dv, ch) {
  const out = new Float32Array(ch.count * 3);
  for (let i = 0; i < ch.count * 3; i++) {
    const v = dv.getFloat32(ch.start + i * 4, true);
    if (!Number.isFinite(v)) return null;
    out[i] = v;
  }
  return out;
}
function auxAgree(dv, strips, ch) {
  const [, , , b, c, d] = ch;
  if (b.itemSize !== 4 || b.kind !== 8 || b.flags !== 2) return false;
  if (c.itemSize !== 4 || c.kind !== 8 || c.flags !== 2) return false;
  if (d.itemSize !== 1 || d.kind !== 8 || d.flags !== 2) return false;
  if (c.count !== strips.length) return false;
  let total = 0;
  for (let i = 0; i < strips.length; i++) {
    if (strips[i] < 1) return false;
    const ep = strips[i] * 2 - 2;
    total += ep;
    if (dv.getUint32(c.start + i * 4, true) !== ep) return false;
  }
  if (!((b.count === 0 && d.count === 0) || (b.count === total && d.count === total))) return false;
  for (let i = 0; i < b.count; i++) if (!Number.isFinite(dv.getFloat32(b.start + i * 4, true))) return false;
  return true;
}
function parseTable(b, dv, at) {
  const ch = [];
  let cur = at;
  for (let i = 0; i < 6; i++) {
    const c = readChannel(b, dv, cur);
    if (!c) return null;
    ch.push(c); cur = c.end;
  }
  const [s, p, n] = ch;
  if (s.itemSize !== 4 || s.kind !== 8 || s.flags !== 2) return null;
  if (p.itemSize !== 12 || p.kind !== 100 || p.flags !== 2) return null;
  if (n.itemSize !== 12 || n.kind !== 100 || n.flags !== 2) return null;
  const strips = new Uint32Array(s.count);
  let vTotal = 0;
  for (let i = 0; i < s.count; i++) { strips[i] = dv.getUint32(s.start + i * 4, true); vTotal += strips[i]; }
  if (!strips.length || p.count === 0 || vTotal !== p.count) return null;
  if (n.count > 0 && n.count !== p.count) return null;
  if (!auxAgree(dv, strips, ch)) return null;
  const pos = readVecs(dv, p), nrm = readVecs(dv, n);
  if (!pos || !nrm) return null;
  return { table: { strips, pos, nrm }, cursor: cur };
}
function triCount(t) { let c = 0; for (const l of t.strips) if (l > 2) c += l - 2; return c; }
function headerLen(p, dv, h) {
  if (h + EXTENDED_HDR <= p.length && dv.getUint32(h + 8, true) === 1 && dv.getUint32(h + 12, true) === 0
      && dv.getUint32(h + 16, true) === 0 && dv.getUint32(h + 20, true) !== 0) {
    let zero = true;
    for (let i = 24; i < EXTENDED_HDR; i++) if (p[h + i] !== 0) { zero = false; break; }
    if (zero) return EXTENDED_HDR;
  }
  return COMPACT_HDR;
}
function headerAgrees(p, dv, h, t) {
  return h + 8 <= p.length && dv.getUint32(h, true) === triCount(t) && dv.getUint32(h + 4, true) === t.strips.length;
}
function parseTableSequence(p, dv, at, limit) {
  const first = parseTable(p, dv, at);
  if (!first || first.cursor > limit) return null;
  const res = [{ start: at, end: first.cursor, table: first.table }];
  let cur = first.cursor;
  const needle = Uint8Array.of(4, 0, 0, 0);
  while (cur + CH_HDR <= limit) {
    const r = indexOf(p, needle, cur, limit);
    if (r < 0) break;
    cur = r;
    const nx = parseTable(p, dv, cur);
    if (nx && nx.cursor <= limit) { res.push({ start: cur, end: nx.cursor, table: nx.table }); cur = nx.cursor; }
    else cur += 4;
  }
  return res;
}

/* ------------------------------------------------------------ face extraction */
function extractFaces(p, dv, classes) {
  const markers = findAll(p, FACE_TESS);
  const faces = [];
  for (let i = 0; i < markers.length; i++) {
    const m = markers[i], h = m + FACE_TESS.length;
    if (h + 8 > p.length) continue;
    const tc = dv.getUint32(h, true), sc = dv.getUint32(h + 4, true);
    let limit = p.length;
    const cls = classes.find((c) => c.name === 'uoTempFaceTessData_c' && c.classOffset + 6 === m);
    if (cls) limit = cls.contentEnd;
    else if (i + 1 < markers.length) limit = markers[i + 1];
    const tables = parseTableSequence(p, dv, h + headerLen(p, dv, h), limit);
    if (!tables || !tables.length) continue;
    if (triCount(tables[0].table) !== tc || tables[0].table.strips.length !== sc) continue;
    for (const t of tables) faces.push({ ...t, metaStart: t.end, metaEnd: limit });
  }
  appendReferencedFaces(p, dv, classes, faces);
  faces.sort((a, b) => a.start - b.start);
  for (let i = 0; i < faces.length; i++) {
    if (i + 1 < faces.length) faces[i].metaEnd = Math.min(faces[i].metaEnd, faces[i + 1].start);
    faces[i].featureId = featureSourceId(p, faces[i].metaStart, faces[i].metaEnd);
  }
  return faces;
}

function appendReferencedFaces(p, dv, classes, faces) {
  const tags = new Set();
  const faceClasses = classes.filter((c) => c.name === 'uoTempFaceTessData_c');
  for (const f of faces) {
    for (const w of [COMPACT_HDR, EXTENDED_HDR]) {
      const at = f.start - (w + 2);
      if (at < 0) continue;
      const tag = u16(p, at);
      if ((tag & 0x8000) === 0 || tag === 0xffff || tag === 0x8000) continue;
      const inside = faceClasses.some((c) => c.contentStart <= at && f.end <= c.contentEnd);
      if (inside && headerLen(p, dv, at + 2) === w && headerAgrees(p, dv, at + 2, f.table)) tags.add(tag);
    }
  }
  if (tags.size !== 1) return;
  const tag = [...tags][0], b0 = tag & 0xff, b1 = tag >> 8;
  let first = Infinity;
  const known = new Map();
  for (const f of faces) { first = Math.min(first, f.start); known.set(f.start, f.end); }
  if (first === Infinity) return;
  let pp = first;
  while (pp + 2 < p.length) {
    if (p[pp] === b0 && p[pp + 1] === b1) {
      const h = pp + 2, start = h + headerLen(p, dv, h);
      if (known.has(start)) { pp = known.get(start); continue; }
      let limit = p.length;
      for (const c of classes) if (c.classOffset > pp) { limit = c.classOffset; break; }
      const t = parseTable(p, dv, start);
      if (t && t.cursor <= limit && headerAgrees(p, dv, h, t.table)) {
        faces.push({ start, end: t.cursor, table: t.table, metaStart: t.cursor, metaEnd: limit });
        pp = t.cursor; continue;
      }
      pp += 2;
    } else pp++;
  }
}

function utf16Strings(p, start, end) {
  const out = [];
  const lim = Math.min(end, p.length);
  let at = start;
  while (at + 4 <= lim) {
    if (p[at] === 0xff && p[at + 1] === 0xfe && p[at + 2] === 0xff) {
      const n = p[at + 3], te = at + 4 + n * 2;
      if (te <= lim) {
        let s = '';
        for (let i = 0; i < n; i++) s += String.fromCharCode(u16(p, at + 4 + i * 2));
        out.push(s); at = te; continue;
      }
    }
    at++;
  }
  return out;
}
function featureSourceId(p, start, end) {
  let id = null;
  for (const s of utf16Strings(p, start, end)) {
    const parts = s.trim().split(',');
    if (parts.length >= 3 && parts[0].startsWith('mo') && parts[0].endsWith('SurfIdRep_c')) {
      const f = Number(parts[1]);
      if (!Number.isInteger(f) || f === 0 || f === 0xffffffff) continue;
      if (id === null) id = f; else if (id !== f) return null;
    }
  }
  return id;
}

/* ------------------------------------------------------------------- colors */
function inlineDefs(p, dv, start, end) {
  const list = [];
  const lim = Math.min(end, p.length);
  for (let at = start; at + 2 <= lim; at++) {
    if (p[at] !== 0x33 || p[at + 1] !== 0x80) continue;
    const po = at + 2;
    if (po + 4 > lim) continue;
    const color = dv.getUint32(po, true);
    const nh = po + 16;
    if (nh + 4 <= lim && p[nh] === 0xff && p[nh + 1] === 0xfe && p[nh + 2] === 0xff) {
      const n = p[nh + 3], ne = nh + 4 + n * 2;
      if (ne <= lim) {
        let s = '';
        for (let i = 0; i < n; i++) s += String.fromCharCode(u16(p, nh + 4 + i * 2));
        s = s.trim();
        if (s) list.push({ name: s, color });
      }
    }
  }
  return list;
}
function featureColors(vs) {
  const res = new Map();
  if (!vs) return res;
  const dv = new DataView(vs.buffer, vs.byteOffset, vs.byteLength);
  const classes = readClassIntervals(vs).filter((c) => c.name === 'moCompFeature_c');
  for (const m of findAll(vs, FEATURE_RECORD)) {
    const at = m - 30;
    if (at < 0 || at + 36 > vs.length) continue;
    if (!classes.some((c) => c.contentStart <= at && at + 36 <= c.contentEnd)) continue;
    if (dv.getUint32(at, true) !== 0x4268) continue;
    if (dv.getUint32(at + 12, true) !== 1 || dv.getUint32(at + 16, true) !== 1 || dv.getUint32(at + 20, true) !== 2) continue;
    if (vs[at + 24] !== 0x07 || vs[at + 25] !== 0x80 || vs[at + 26] !== 1 || vs[at + 27] || vs[at + 28] || vs[at + 29]) continue;
    const src = dv.getUint32(at + 4, true);
    if (src !== 0 && src !== 0xffffffff) res.set(src, dv.getUint32(at + 32, true));
  }
  return res;
}
function resolveAppearances(p, dv, classes, faces, fcolors) {
  const res = faces.map(() => ({ name: null, color: null }));
  let prevEnd = 0;
  for (const c of classes) {
    if (c.name !== 'uoBodyPropInfo_c') continue;
    const defs = inlineDefs(p, dv, c.contentStart, c.contentEnd);
    if (defs.length === 1) faces.forEach((f, i) => { if (prevEnd <= f.start && f.end <= c.classOffset) res[i] = defs[0]; });
    prevEnd = c.contentEnd;
  }
  faces.forEach((f, i) => { if (f.featureId != null && fcolors.has(f.featureId)) res[i] = { name: null, color: fcolors.get(f.featureId) }; });
  const faceClasses = classes.filter((c) => c.name === 'uoTempFaceTessData_c');
  faces.forEach((f, i) => {
    const fc = faceClasses.find((c) => c.contentStart <= f.start && f.start < c.contentEnd);
    if (!fc) return;
    const defs = inlineDefs(p, dv, f.metaStart, Math.min(f.metaEnd, fc.contentEnd));
    if (defs.length === 1) res[i] = defs[0];
  });
  return res;
}
// Windows COLORREF 0x00BBGGRR -> [r,g,b] 0..1
function colorRef(c) { return [(c & 0xff) / 255, ((c >> 8) & 0xff) / 255, ((c >> 16) & 0xff) / 255]; }

/* -------------------------------------------------------------- face tess */
function facesFromFaceTessellations(c) {
  const faces = [];
  for (const n of c.names) {
    if (!/FaceTessellations\//i.test(n) || /Directory$/i.test(n)) continue;
    let d = n.toLowerCase().endsWith('__zlb') ? unZlb(c.get(n)) : c.get(n);
    if (!d || d.length < 64) continue;
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    let cur = 0;
    while (cur + CH_HDR <= d.length) {
      if (dv.getUint32(cur, true) === 4 && dv.getUint32(cur + 4, true) === 8 && dv.getUint32(cur + 8, true) === 2) {
        const t = parseTable(d, dv, cur);
        if (t) { faces.push({ start: cur, end: t.cursor, table: t.table }); cur = t.cursor; continue; }
      }
      cur += 4;
    }
  }
  return faces;
}

/* --------------------------------------------------------------- packing */
function stripTriangles(strips) {
  const n = triCount({ strips });
  const idx = new Uint32Array(n * 3);
  let k = 0, base = 0;
  for (const len of strips) {
    for (let i = 0; i < len - 2; i++) {
      if (i % 2 === 0) { idx[k++] = base + i; idx[k++] = base + i + 1; idx[k++] = base + i + 2; }
      else { idx[k++] = base + i; idx[k++] = base + i + 2; idx[k++] = base + i + 1; }
    }
    base += len;
  }
  return idx;
}
// boundary edges of one B-rep face = true CAD edges
function outlineEdges(pos, tris, out) {
  const canon = new Uint32Array(pos.length / 3);
  const seen = new Map();
  for (let i = 0; i < canon.length; i++) {
    const k = pos[i * 3] + ',' + pos[i * 3 + 1] + ',' + pos[i * 3 + 2];
    let c = seen.get(k);
    if (c === undefined) { c = i; seen.set(k, i); }
    canon[i] = c;
  }
  const uses = new Map();
  const add = (a, b) => { if (a === b) return; const k = a < b ? a * 4294967296 + b : b * 4294967296 + a; uses.set(k, (uses.get(k) || 0) + 1); };
  for (let t = 0; t < tris.length; t += 3) {
    const a = canon[tris[t]], b = canon[tris[t + 1]], c = canon[tris[t + 2]];
    add(a, b); add(b, c); add(c, a);
  }
  for (const [k, n] of uses) {
    if (n !== 1) continue;
    const a = Math.floor(k / 4294967296), b = k % 4294967296;
    out.push(pos[a * 3] * 1000, pos[a * 3 + 1] * 1000, pos[a * 3 + 2] * 1000, pos[b * 3] * 1000, pos[b * 3 + 1] * 1000, pos[b * 3 + 2] * 1000);
  }
}

// Group faces by appearance into bodies: [{name, color:[r,g,b]|null, position, normal, index, edges}]
function pack(faces, appearances) {
  const groups = new Map();
  faces.forEach((f, i) => {
    const a = appearances[i] || {};
    const key = (a.color ?? 'none') + '|' + (a.name || '');
    if (!groups.has(key)) groups.set(key, { name: a.name, color: a.color != null ? colorRef(a.color) : null, faces: [] });
    groups.get(key).faces.push(f);
  });
  const bodies = [];
  for (const g of groups.values()) {
    let nv = 0, nt = 0;
    const tri = g.faces.map((f) => { const t = stripTriangles(f.table.strips); nv += f.table.pos.length / 3; nt += t.length; return t; });
    const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), index = new Uint32Array(nt);
    const edges = [];
    let vo = 0, io = 0;
    g.faces.forEach((f, i) => {
      const { pos, nrm } = f.table;
      for (let k = 0; k < pos.length; k++) position[vo * 3 + k] = pos[k] * 1000; // metres -> mm
      if (nrm.length === pos.length) normal.set(nrm, vo * 3);
      const t = tri[i];
      for (let k = 0; k < t.length; k++) index[io + k] = t[k] + vo;
      outlineEdges(pos, t, edges);
      vo += pos.length / 3; io += t.length;
    });
    const hasNormals = g.faces.every((f) => f.table.nrm.length === f.table.pos.length);
    bodies.push({ name: g.name, color: g.color, position, normal: hasNormals ? normal : null, index, edges: new Float32Array(edges), faceCount: g.faces.length });
  }
  return bodies;
}

function findPreviewPng(c) {
  for (const n of c.names) {
    if (!/preview/i.test(n)) continue;
    let d = c.get(n);
    if (!d) continue;
    const sig = indexOf(d, Uint8Array.of(0x89, 0x50, 0x4e, 0x47), 0, Math.min(d.length, 64));
    if (sig >= 0) return d.slice(sig);
  }
  return null;
}

/* ------------------------------------------------------------------- main */
export function readSolidWorks(buffer) {
  const data = new Uint8Array(buffer);
  const c = openContainer(data);
  let bodies = [];
  const dl = findStream(c, 'Contents/DisplayLists');
  if (dl) {
    const dv = new DataView(dl.buffer, dl.byteOffset, dl.byteLength);
    const classes = readClassIntervals(dl);
    const faces = extractFaces(dl, dv, classes);
    if (faces.length) {
      const fcol = featureColors(findStream(c, 'ThirdPtyStore/VisualStates'));
      bodies = pack(faces, resolveAppearances(dl, dv, classes, faces, fcol));
    }
  }
  if (!bodies.length) {
    const faces = facesFromFaceTessellations(c);
    if (faces.length) bodies = pack(faces, faces.map(() => ({})));
  }
  return { bodies, preview: bodies.length ? null : findPreviewPng(c), legacy: isOle(data) };
}
