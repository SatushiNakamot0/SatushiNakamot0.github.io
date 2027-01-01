/* A real LDPC (49,24) code. Each point of the head is one 24-bit message: 8 bits for x, y and z.
   Channel: BPSK with additive white Gaussian noise. Decoder: normalised min-sum, 8 iterations at most. */
const N = 49, K = 24;
const CHECKS = [[0,7,14,21,28,35,42],[1,8,15,22,29,36,43],[2,9,16,23,30,37,44],[3,10,17,24,31,38,45],[4,11,18,25,32,39,46],[5,12,19,26,33,40,47],[6,13,20,27,34,41,48],[0,13,19,25,31,37,43],[1,7,20,26,32,38,44],[2,8,14,27,33,39,45],[3,9,15,21,34,40,46],[4,10,16,22,28,41,47],[5,11,17,23,29,35,48],[6,12,18,24,30,36,42],[0,12,17,22,34,39,44],[1,13,18,23,28,40,45],[2,7,19,24,29,41,46],[3,8,20,25,30,35,47],[4,9,14,26,31,36,48],[5,10,15,27,32,37,42],[6,11,16,21,33,38,43],[0,11,15,26,30,41,45],[1,12,16,27,31,35,46],[2,13,17,21,32,36,47],[3,7,18,22,33,37,48],[4,8,19,23,34,38,42],[5,9,20,24,28,39,43],[6,10,14,25,29,40,44]];

// Row-reduce the parity-check matrix once: pivot columns become parity, the other 24 carry the message.
const rows = CHECKS.map(c => { const r = new Uint8Array(N); c.forEach(i => r[i] = 1); return r; });
const pivots = [];
for (let col = N - 1, top = 0; col >= 0 && top < rows.length; col--) {
  const at = rows.findIndex((r, i) => i >= top && r[col]);
  if (at < 0) continue;
  [rows[top], rows[at]] = [rows[at], rows[top]];
  rows.forEach((r, i) => { if (i !== top && r[col]) for (let j = 0; j < N; j++) r[j] ^= rows[top][j]; });
  pivots.push(col); top++;
}
const info = [...Array(N).keys()].filter(i => !pivots.includes(i));
if (info.length !== K) throw new Error('unexpected code rank');

const DEG = CHECKS[0].length, E = CHECKS.length * DEG, edge = Int32Array.from(CHECKS.flat());

export function encode(bytes, count) {
  const words = new Uint8Array(count * N);
  for (let w = 0; w < count; w++) {
    const o = w * N;
    for (let b = 0; b < K; b++) words[o + info[b]] = bytes[w * 3 + (b >> 3)] >> (7 - (b & 7)) & 1;
    for (let p = 0; p < pivots.length; p++) {
      let s = 0;
      for (let b = 0; b < K; b++) s ^= rows[p][info[b]] & words[o + info[b]];
      words[o + pivots[p]] = s;
    }
  }
  return words;
}

export function noise(length) {
  const z = new Float32Array(length);
  for (let i = 0; i < length; i += 2) {
    const r = Math.sqrt(-2 * Math.log(1 - Math.random())), a = 6.283185307 * Math.random();
    z[i] = r * Math.cos(a); if (i + 1 < length) z[i + 1] = r * Math.sin(a);
  }
  return z;
}

const read = (bit, out, w) => {
  for (let c = 0; c < 3; c++) { let v = 0; for (let b = 0; b < 8; b++) v = v << 1 | bit(info[c * 8 + b]); out[w * 3 + c] = v; }
};

const spread = db => Math.sqrt(1 / (2 * (K / N) * 10 ** (db / 10)));

// What arrives, read bit by bit with no repair
export function receive(words, z, count, db) {
  const sigma = spread(db), raw = new Uint8Array(count * 3);
  for (let w = 0; w < count; w++) { const o = w * N; read(i => (words[o + i] ? -1 : 1) + sigma * z[o + i] < 0 ? 1 : 0, raw, w); }
  return raw;
}

export function repair(words, z, count, db) {
  const sigma = spread(db), fixed = new Uint8Array(count * 3);
  const sum = new Float32Array(N), msg = new Float32Array(E);
  for (let w = 0; w < count; w++) {
    const o = w * N;
    for (let i = 0; i < N; i++) sum[i] = (words[o + i] ? -1 : 1) + sigma * z[o + i];
    msg.fill(0);
    for (let it = 0; it < 8; it++) {
      let ok = true;
      for (let c = 0; c < E; c += DEG) {
        let s = 0;
        for (let e = c; e < c + DEG; e++) s ^= sum[edge[e]] < 0 ? 1 : 0;
        if (s) { ok = false; break; }
      }
      if (ok) break;
      for (let c = 0; c < E; c += DEG) {
        let m1 = 1e9, m2 = 1e9, who = -1, sign = 1;
        for (let e = c; e < c + DEG; e++) {
          const q = sum[edge[e]] - msg[e], a = Math.abs(q);
          if (q < 0) sign = -sign;
          if (a < m1) { m2 = m1; m1 = a; who = e; } else if (a < m2) m2 = a;
        }
        for (let e = c; e < c + DEG; e++) {
          const v = edge[e], q = sum[v] - msg[e];
          const r = 0.8 * (e === who ? m2 : m1) * (q < 0 ? -sign : sign);
          sum[v] = q + r; msg[e] = r;
        }
      }
    }
    read(i => sum[i] < 0 ? 1 : 0, fixed, w);
  }
  return fixed;
}

export const wrong = (a, b, count) => {
  let n = 0;
  for (let i = 0; i < count * 3; i += 3) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++;
  return n;
};
