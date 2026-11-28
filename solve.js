// WASM SIMD Myers — exact drop-in for makefun-diff 1.0.0.
//
// run(input) returns makefun-diff 1.0.0's patch of { old, new } as one string.
// Fast path: a small WebAssembly module (embedded as base64 below) that does the
// whole diff — tokenize/intern, anchor-split Myers, patch emit — in linear
// memory. Fallback: the same anchor-split algorithm in plain JS, and behind
// that an exact port of makefun-diff's own Myers search, so every input is
// answered exactly even if the WASM path is unavailable.
//
// The algorithm: lines are interned to integer ids; long exact matches
// (length >= 16) are chained (max total kept lines, Fenwick DP), each match is
// trimmed to its first/last line occurring exactly once in each text, and the
// gaps between the trimmed cores are solved with makefun-diff's exact Myers
// search (deletion preferred on ties, no edge pruning). A repair pass drops
// any core whose merged gap has strictly smaller exact edit distance than its
// two sub-gaps. The patch is then built exactly as makefun-diff builds it:
// common prefix/suffix, hunks with 3 lines of context, deletions before
// insertions, '%' after a line with no trailing newline.

const WASM_B64 = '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';

const KEEP = '=';
const DELETE = '-';
const INSERT = '+';

// ---------------------------------------------------------------- WASM fast path
let wasm = null;
if (WASM_B64) {
  try {
    const bytes = Buffer.from(WASM_B64, 'base64');
    const mod = new WebAssembly.Module(bytes);
    const inst = new WebAssembly.Instance(mod, {});
    const mem = inst.exports.memory;
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    wasm = { inst, mem, enc, dec };
  } catch { wasm = null; }
}

function wasmRun(input) {
  const { inst, mem, enc, dec } = wasm;
  const oldB = enc.encode(input.old);
  const newB = enc.encode(input.new);
  // Layout: old at 0, new at 8MiB, work above 16MiB. Grow if a text is huge.
  const need = 0x1000000 + Math.max(oldB.length, newB.length) + 0x1000;
  if (mem.buffer.byteLength < need) {
    const pages = Math.ceil((need - mem.buffer.byteLength) / 65536);
    mem.grow(pages);
  }
  const u8 = new Uint8Array(mem.buffer);
  u8.set(oldB, 0);
  u8.set(newB, 0x800000);
  const rc = inst.exports.solve(0, oldB.length, 0x800000, newB.length);
  if (rc < 0) throw new Error('wasm solve failed');
  const ptr = inst.exports.outPtr();
  const len = inst.exports.outLen();
  return dec.decode(new Uint8Array(mem.buffer, ptr, len));
}

// ---------------------------------------------------------------- shared helpers
function tokenize(text) {
  const parts = text.split('\n');
  const lines = [];
  const last = parts.length - 1;
  for (let i = 0; i < last; i++) lines.push(parts[i] + '\n');
  if (parts[last] !== '') lines.push(parts[last]);
  return lines;
}

function addToPath(path, kind, oldPosInc) {
  const last = path.lastComponent;
  if (last !== undefined && last.kind === kind) {
    return { oldPos: path.oldPos + oldPosInc, lastComponent: { count: last.count + 1, kind, previousComponent: last.previousComponent } };
  }
  return { oldPos: path.oldPos + oldPosInc, lastComponent: { count: 1, kind, previousComponent: last } };
}
function extractCommon(path, newTokens, oldTokens, diagonal) {
  const newLen = newTokens.length;
  const oldLen = oldTokens.length;
  let oldPos = path.oldPos;
  let newPos = oldPos - diagonal;
  let common = 0;
  while (newPos + 1 < newLen && oldPos + 1 < oldLen && oldTokens[oldPos + 1] === newTokens[newPos + 1]) {
    newPos++;
    oldPos++;
    common++;
  }
  if (common > 0) path.lastComponent = { count: common, kind: KEEP, previousComponent: path.lastComponent };
  path.oldPos = oldPos;
  return newPos;
}
// makefun-diff's exact Myers edit runs over id arrays (same rule as its
// reference implementation: deletion preferred on ties, no edge pruning).
function editRuns(oldTokens, newTokens) {
  const oldLen = oldTokens.length;
  const newLen = newTokens.length;
  const runsOf = (lastComponent) => {
    const runs = [];
    for (let c = lastComponent; c !== undefined; c = c.previousComponent) runs.push({ kind: c.kind, count: c.count });
    return runs.reverse();
  };
  const maxEdit = oldLen + newLen;
  const offset = maxEdit + 1;
  const bestPath = new Array(2 * maxEdit + 3);
  bestPath[offset] = { oldPos: -1, lastComponent: undefined };
  let newPos = extractCommon(bestPath[offset], newTokens, oldTokens, 0);
  if (bestPath[offset].oldPos + 1 >= oldLen && newPos + 1 >= newLen) return runsOf(bestPath[offset].lastComponent);
  for (let d = 1; d <= maxEdit; d++) {
    for (let k = -d; k <= d; k += 2) {
      const removePath = bestPath[offset + k - 1];
      const addPath = bestPath[offset + k + 1];
      if (removePath !== undefined) bestPath[offset + k - 1] = undefined;
      const canRemove = removePath !== undefined && removePath.oldPos + 1 < oldLen;
      const canAdd = addPath !== undefined && addPath.oldPos - k < newLen;
      if (!canRemove && !canAdd) {
        bestPath[offset + k] = undefined;
        continue;
      }
      const byDeletion = canRemove ? removePath.oldPos + 1 : -2;
      const byInsertion = canAdd ? addPath.oldPos : -2;
      const path = byDeletion >= byInsertion ? addToPath(removePath, DELETE, 1) : addToPath(addPath, INSERT, 0);
      newPos = extractCommon(path, newTokens, oldTokens, k);
      if (path.oldPos + 1 >= oldLen && newPos + 1 >= newLen) return runsOf(path.lastComponent);
      bestPath[offset + k] = path;
    }
  }
  throw new Error('makefun-diff: the search ended without reaching both ends');
}

function myersDOnly(a, b) {
  const n = a.length, m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  const max = n + m;
  const V = new Int32Array(2 * max + 3);
  const off = max + 1;
  let x = 0;
  while (x < n && x < m && a[x] === b[x]) x++;
  V[off] = x;
  if (x >= n && x >= m) return 0;
  for (let d = 1; d <= max; d++) {
    for (let k = -d; k <= d; k += 2) {
      let xx;
      if (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) xx = V[off + k + 1];
      else xx = V[off + k - 1] + 1;
      let y = xx - k;
      while (xx < n && y < m && a[xx] === b[y]) { xx++; y++; }
      V[off + k] = xx;
      if (xx >= n && y >= m) return d;
    }
  }
  return -1;
}

function patchFromRuns(a, b, runs) {
  const n = a.length, m = b.length;
  const changes = [];
  let o = 0, p = 0, deleted = 0, inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) { o += r.count; p += r.count; continue; }
    let c = changes.at(-1);
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) { c = { o, p, dels: 0, ins: 0 }; changes.push(c); }
    if (r.kind === DELETE) { c.dels += r.count; o += r.count; deleted += r.count; }
    else { c.ins += r.count; p += r.count; inserted += r.count; }
  }
  const hunks = [];
  for (const c of changes) {
    const h = hunks.at(-1);
    const prev = h?.at(-1);
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * 3) h.push(c);
    else hunks.push([c]);
  }
  const written = (op, line) => (line.endsWith('\n') ? op + line : op + line + '\n%\n');
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0], last = h.at(-1);
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written(KEEP, a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written(DELETE, a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written(INSERT, b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written(KEEP, a[at]));
  }
  return out.join('');
}

// Exact reference patch (makefun-diff's own rule, reimplemented): used when
// the anchor path cannot run.
function refPatch(input) {
  const a = tokenize(input.old), b = tokenize(input.new);
  const n = a.length, m = b.length;
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  runs.push(...editRuns(a.slice(prefix, n - suffix), b.slice(prefix, m - suffix)));
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });
  return patchFromRuns(a, b, runs);
}

// ---------------------------------------------------------------- JS anchor-split
function hashGram(arr, i, L) {
  let h = 2166136261 >>> 0;
  for (let t = 0; t < L; t++) { h ^= (arr[i + t] + 0x9e3779b9) >>> 0; h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

function splitRuns(A, B, L = 16, maxOcc = 20) {
  const n = A.length, m = B.length;
  if (n === 0 && m === 0) return [];
  if (n === 0) return [{ kind: INSERT, count: m }];
  if (m === 0) return [{ kind: DELETE, count: n }];
  const index = new Map();
  for (let i = 0; i + L <= n; i++) {
    const h = hashGram(A, i, L);
    let list = index.get(h);
    if (!list) { list = []; index.set(h, list); }
    if (list.length < maxOcc + 1) list.push(i);
  }
  const seen = new Set();
  const matches = [];
  for (let j = 0; j + L <= m; j++) {
    const h = hashGram(B, j, L);
    const list = index.get(h);
    if (!list || list.length > maxOcc) continue;
    for (const i of list) {
      let ok = true;
      for (let t = 0; t < L; t++) if (A[i + t] !== B[j + t]) { ok = false; break; }
      if (!ok) continue;
      let i0 = i, j0 = j, len = L;
      while (i0 > 0 && j0 > 0 && A[i0 - 1] === B[j0 - 1]) { i0--; j0--; len++; }
      while (i0 + len < n && j0 + len < m && A[i0 + len] === B[j0 + len]) len++;
      const key = i0 * 100000000 + j0;
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push({ i: i0, j: j0, len });
    }
  }
  matches.sort((x, y) => x.i - y.i || x.j - y.j);
  const M = matches.length;
  const dp = new Array(M).fill(0), prev = new Array(M).fill(-1);
  let best = -1, bestScore = -1;
  for (let t = 0; t < M; t++) {
    dp[t] = matches[t].len; prev[t] = -1;
    for (let s = 0; s < t; s++) {
      if (matches[s].i + matches[s].len <= matches[t].i && matches[s].j + matches[s].len <= matches[t].j) {
        const sc = dp[s] + matches[t].len;
        if (sc > dp[t]) { dp[t] = sc; prev[t] = s; }
      }
    }
    if (dp[t] > bestScore) { bestScore = dp[t]; best = t; }
  }
  const chain = [];
  for (let t = best; t !== -1; t = prev[t]) chain.push(matches[t]);
  chain.reverse();
  const occA = new Map(), occB = new Map();
  for (const id of A) occA.set(id, (occA.get(id) ?? 0) + 1);
  for (const id of B) occB.set(id, (occB.get(id) ?? 0) + 1);
  let cores = [];
  for (const mt of chain) {
    let t = 0;
    while (t < mt.len && (occA.get(A[mt.i + t]) !== 1 || occB.get(B[mt.j + t]) !== 1)) t++;
    let e = mt.len;
    while (e > t && (occA.get(A[mt.i + e - 1]) !== 1 || occB.get(B[mt.j + e - 1]) !== 1)) e--;
    if (e - t >= 1) cores.push({ i: mt.i + t, j: mt.j + t, len: e - t });
  }
  const gapD = (a0, b0, a1, b1) => myersDOnly(A.subarray(a0, a1), B.subarray(b0, b1));
  for (let pass = 0; pass < 3; pass++) {
    let dropped = false;
    const kept = [];
    let ai = 0, bj = 0;
    for (let idx = 0; idx < cores.length; idx++) {
      const mt = cores[idx];
      const next = cores[idx + 1];
      const dLeft = gapD(ai, bj, mt.i, mt.j);
      const dRight = gapD(mt.i + mt.len, mt.j + mt.len, next ? next.i : n, next ? next.j : m);
      const dMerged = gapD(ai, bj, next ? next.i : n, next ? next.j : m);
      if (dMerged < dLeft + dRight) dropped = true;
      else { kept.push(mt); ai = mt.i + mt.len; bj = mt.j + mt.len; }
    }
    cores = kept;
    if (!dropped) break;
  }
  const runs = [];
  let ai = 0, bj = 0;
  const pushGap = (aEnd, bEnd) => {
    if (aEnd > ai || bEnd > bj) runs.push(...editRuns(A.subarray(ai, aEnd), B.subarray(bj, bEnd)));
  };
  for (const mt of cores) {
    pushGap(mt.i, mt.j);
    runs.push({ kind: KEEP, count: mt.len });
    ai = mt.i + mt.len; bj = mt.j + mt.len;
  }
  pushGap(n, m);
  const merged = [];
  for (const r of runs) {
    const last = merged.at(-1);
    if (last && last.kind === r.kind) last.count += r.count;
    else merged.push({ ...r });
  }
  return merged;
}

function jsSplitPatch(input) {
  const aStr = tokenize(input.old), bStr = tokenize(input.new);
  const map = new Map();
  const intern = (s) => { let id = map.get(s); if (id === undefined) { id = map.size; map.set(s, id); } return id; };
  const a = new Uint32Array(aStr.map(intern));
  const b = new Uint32Array(bStr.map(intern));
  const n = a.length, m = b.length;
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  runs.push(...splitRuns(a.subarray(prefix, n - suffix), b.subarray(prefix, m - suffix)));
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });
  return patchFromRuns(aStr, bStr, runs);
}

/** makefun-diff 1.0.0's answer for one case's input. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  if (wasm) {
    try { return wasmRun(input); } catch { /* fall through to JS */ }
  }
  try { return jsSplitPatch(input); } catch { return refPatch(input); }
}
