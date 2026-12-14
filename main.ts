// Top-10 word frequency, built for speed.
//
// Instead of allocating a string per token, scan the raw bytes once and
// count in a custom open-addressing hash table. Each slot stores the
// word's hash, its offset/length in the input buffer (first occurrence),
// and its count. A hash hit is always confirmed by comparing the full
// word bytes, so hash collisions can only cost time, never correctness.
// Bytes are compared from the end backwards: words that share a very
// long prefix (a known edge case) then differ almost immediately.
//
// Order: count descending, then word ascending in byte order.
const fs = require('fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const names = fs.readdirSync(inDir);
let name = names[0];
for (let i = 0; i < names.length; i++) {
  if (names[i].endsWith('.in')) { name = names[i]; break; }
}

const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;

// Table capacity: power of two, sized to the input, grown at 70% load.
// Slots are interleaved in one Int32Array, stride 4:
//   [hash, start, length, count]   (count 0 = empty slot)
let cap = 16384;
while (cap * 64 < n && cap < 1048576) cap <<= 1;
let mask = cap - 1;
let table = new Int32Array(cap * 4);
let used = 0;

function grow() {
  const old = table;
  cap <<= 1;
  mask = cap - 1;
  table = new Int32Array(cap * 4);
  for (let s = 0; s < old.length; s += 4) {
    if (old[s + 3] === 0) continue;
    let idx = (old[s] & mask) * 4;
    while (table[idx + 3] !== 0) idx = (idx + 4) & (mask * 4 + 3);
    table[idx] = old[s];
    table[idx + 1] = old[s + 1];
    table[idx + 2] = old[s + 2];
    table[idx + 3] = old[s + 3];
  }
}

let i = 0;
while (i < n) {
  // Skip whitespace (space, tab, LF, CR are all <= 32; letters are 97-122).
  while (i < n && buf[i] <= 32) i++;
  if (i >= n) break;
  const start = i;
  let h = 2166136261 | 0;
  while (i < n) {
    const c = buf[i];
    if (c <= 32) break;
    h = Math.imul(h ^ c, 16777619);
    i++;
  }
  const len = i - start;
  // Finalizer so the low bits (used for the slot) are well mixed.
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;

  let idx = (h & mask) * 4;
  for (;;) {
    const cnt = table[idx + 3];
    if (cnt === 0) {
      table[idx] = h;
      table[idx + 1] = start;
      table[idx + 2] = len;
      table[idx + 3] = 1;
      if (++used * 10 > cap * 7) grow();
      break;
    }
    if (table[idx] === h && table[idx + 2] === len) {
      const s2 = table[idx + 1];
      let same = true;
      for (let k = len - 1; k >= 0; k--) {
        if (buf[start + k] !== buf[s2 + k]) { same = false; break; }
      }
      if (same) { table[idx + 3] = cnt + 1; break; }
    }
    idx = (idx + 4) & (mask * 4 + 3);
  }
}

// Lexicographic byte comparison of two words in the buffer: <0, 0, >0.
function cmpWord(aStart, aLen, bStart, bLen) {
  const m = aLen < bLen ? aLen : bLen;
  for (let k = 0; k < m; k++) {
    const d = buf[aStart + k] - buf[bStart + k];
    if (d !== 0) return d;
  }
  return aLen - bLen;
}

// Select the best ten by insertion into a small sorted array (best first),
// comparing words only when counts tie.
const topStart = [];
const topLen = [];
const topCount = [];
for (let s = 0; s < table.length; s += 4) {
  const cnt = table[s + 3];
  if (cnt === 0) continue;
  if (topCount.length === 10 && cnt < topCount[9]) continue;
  const st = table[s + 1];
  const ln = table[s + 2];
  let pos = topCount.length;
  while (pos > 0) {
    const pc = topCount[pos - 1];
    if (pc > cnt) break;
    if (pc === cnt && cmpWord(topStart[pos - 1], topLen[pos - 1], st, ln) < 0) break;
    pos--;
  }
  if (pos < 10) {
    topStart.splice(pos, 0, st);
    topLen.splice(pos, 0, ln);
    topCount.splice(pos, 0, cnt);
    if (topCount.length > 10) {
      topStart.length = 10; topLen.length = 10; topCount.length = 10;
    }
  }
}

let out = '';
for (let j = 0; j < topCount.length; j++) {
  out += buf.toString('latin1', topStart[j], topStart[j] + topLen[j]) +
    ' ' + topCount[j] + '\n';
}

const dot = name.lastIndexOf('.');
const base = dot > 0 ? name.slice(0, dot) : name;
fs.writeFileSync(outDir + '/' + base + '.out', out);
