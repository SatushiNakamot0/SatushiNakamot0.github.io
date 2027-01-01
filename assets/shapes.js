/* Every shape the points can take. Each returns { pos, col, nor } for n points, roughly one unit tall. */
const make = n => ({ pos: new Float32Array(n * 3), col: new Float32Array(n * 3), nor: new Float32Array(n * 3) });
const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255);
const put = (a, i, x, y, z) => { a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z; };
const INK = hex(0x0d0e13);

export function head(buffer, n) {
  const v = new DataView(buffer), s = make(n);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    s.pos[i * 3 + a] = v.getInt16(i * 12 + a * 2, true) / 32767;
    s.col[i * 3 + a] = v.getUint8(i * 12 + 6 + a) / 255;
    s.nor[i * 3 + a] = v.getInt8(i * 12 + 9 + a) / 127;
  }
  return s;
}

export const onSphere = (lat, lon, r = 0.5) => {
  const f = lat * Math.PI / 180, l = lon * Math.PI / 180;
  return [r * Math.cos(f) * Math.sin(l), r * Math.sin(f), r * Math.cos(f) * Math.cos(l)];
};

export function globe(mask, n) {
  const s = make(n), land = [], total = Math.round(n / 0.262);
  const isLand = (lat, lon) => { const k = Math.min(359, Math.floor((90 - lat) * 2)) * 720 + Math.min(719, Math.floor((lon + 180) * 2)); return mask[k >> 3] >> (k & 7) & 1; };
  for (let i = 0; i < total; i++) {
    const lat = Math.asin(1 - 2 * (i + 0.5) / total) * 180 / Math.PI, lon = (i * 222.4922359) % 360 - 180;
    if (lat > -62 && isLand(lat, lon)) land.push([lat, lon]);
  }
  const a = hex(0xf3f6ea), b = hex(0x8fdcb2);
  for (let i = 0; i < n; i++) {
    const [lat, lon] = land[i * 7919 % land.length], p = onSphere(lat, lon), t = Math.random();
    put(s.pos, i, ...p); put(s.nor, i, p[0] * 2, p[1] * 2, p[2] * 2);
    put(s.col, i, ...a.map((v, k) => v + (b[k] - v) * t));
  }
  return s;
}

/* Small dump trucks. Too few points to draw one at random, so each truck is laid out on a grid of dots. */
function truck(count) {
  const W = 220, H = 150, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }), ink = '#0d0e13', poly = (col, p) => { g.fillStyle = col; g.beginPath(); p.forEach(q => g.lineTo(...q)); g.fill(); };
  poly('#7a3d00', [[74, 14], [216, 14], [196, 84], [84, 84]]);
  poly(ink, [[6, 108], [6, 62], [26, 30], [66, 30], [66, 108]]); g.clearRect(20, 44, 30, 20);
  poly(ink, [[6, 92], [200, 92], [200, 108], [6, 108]]);
  for (const x of [38, 138, 182]) { g.globalCompositeOperation = 'destination-out'; disc(g, x, 116, 27, '#000'); g.globalCompositeOperation = 'source-over'; disc(g, x, 118, 21, ink); }
  const d = g.getImageData(0, 0, W, H).data;
  let step = 14, dots = [];
  for (; step > 3; step -= .1) {
    const next = [];
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) { const k = ((y | 0) * W + (x | 0)) * 4; if (d[k + 3] > 128) next.push([x / W - .5, (H / 2 - y) / W, d[k] / 255, d[k + 1] / 255, d[k + 2] / 255]); }
    if (next.length > count) break;
    dots = next;
  }
  return { dots, step: step / W };
}
export const MACHINES = 122;
export function fleet(n, cols, cell, aspectRows) {
  const s = make(n), rows = Math.ceil(MACHINES / cols), owner = new Uint8Array(n), centres = [], k = cell * .8;
  for (let m = 0; m < MACHINES; m++) centres.push([(m % cols - (cols - 1) / 2) * cell, ((rows - 1) / 2 - Math.floor(m / cols)) * cell * aspectRows, 0]);
  const { dots, step } = truck(Math.floor(n / MACHINES));
  for (let i = 0; i < n; i++) {
    const m = i % MACHINES, [x, y, r, g, b] = dots[Math.floor(i / MACHINES) % dots.length];
    owner[i] = m; put(s.pos, i, centres[m][0] + x * k, centres[m][1] + y * k, 0); put(s.col, i, r, g, b);
  }
  return { ...s, owner, centres, dot: step * k * 1.12 };
}

/* Chess king, turned on a lathe */
export function king(n) {
  const P = [[0, -.5], [.24, -.5], [.25, -.44], [.2, -.4], [.21, -.36], [.13, -.3], [.085, -.1], [.075, .1], [.15, .13], [.15, .155], [.09, .175], [.13, .31], [.14, .325], [.06, .36], [0, .37]];
  const s = make(n), seg = []; let area = 0;
  for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i], l = Math.hypot(c - a, d - b); area += l * (a + c + .02); seg.push({ a, b, c, d, l, upto: area }); }
  const cross = Math.round(n * .045);
  for (let i = 0; i < n; i++) {
    let shade;
    if (i < cross) {
      const up = Math.random() < .55, w = up ? [.034, .13, .034] : [.11, .036, .034], ax = Math.floor(Math.random() * 3), q = [0, 1, 2].map(() => Math.random() - .5), nn = [0, 0, 0];
      q[ax] = q[ax] < 0 ? -.5 : .5; nn[ax] = q[ax] * 2;
      put(s.pos, i, q[0] * w[0], .43 + q[1] * w[1], q[2] * w[2]); put(s.nor, i, ...nn); shade = nn[0] * .5 + nn[1] * .5;
    } else {
      const r = Math.random() * area, e = seg.find(q => q.upto >= r), t = Math.random(), A = Math.random() * 6.2832;
      const R = e.a + (e.c - e.a) * t, nr = (e.d - e.b) / e.l, ny = -(e.c - e.a) / e.l;
      put(s.pos, i, R * Math.cos(A), e.b + (e.d - e.b) * t, R * Math.sin(A)); put(s.nor, i, nr * Math.cos(A), ny, nr * Math.sin(A));
      shade = nr * Math.cos(A) * -.5 + ny * .6 + nr * Math.sin(A) * .3;
    }
    const L = Math.max(0, shade); put(s.col, i, INK[0] + L * .12, INK[1] + L * .55, INK[2] + L * .42);
  }
  return s;
}

/* Flat pictures, drawn once and sampled */
const DRAW = {
  chip(g) { g.lineWidth = 9; for (let i = 0; i < 6; i++) { const p = 68 + i * 24; line(g, [[p, 20], [p, 236]]); line(g, [[20, p], [236, p]]); } box(g, 48, 48, 160, 160, INKS); box(g, 92, 92, 72, 72, '#fff'); },
  automaton(g) {
    g.lineWidth = 7; line(g, [[6, 150], [34, 150]]); arc(g, 140, 128, 78, -2.5, -.65); arc(g, 140, 128, 78, .65, 2.5); arc(g, 62, 84, 26, 2.3, 7.1);
    tip(g, 36, 150, 0); tip(g, 198, 84, .95); tip(g, 82, 176, 4.1);
    for (const [x, e] of [[68, 0], [208, 1]]) { disc(g, x, 138, 36, INKS); disc(g, x, 138, 28, e ? '#fff' : '#ff5b3a'); if (e) { disc(g, x, 138, 20, INKS); disc(g, x, 138, 13, '#fff'); } }
  },
  yaz(g) { g.lineWidth = 24; g.lineCap = 'round'; line(g, [[128, 18], [128, 238]]); arc(g, 128, 22, 74, .25, 2.89); arc(g, 128, 234, 74, 3.39, 6.03); },
  stream(g) { g.lineWidth = 15; g.lineCap = 'round'; for (let k = 0; k < 5; k++) { const p = []; for (let x = 12; x <= 244; x += 4) p.push([x, 50 + k * 39 + Math.sin(x / 26 + k * .7) * 15]); line(g, p); disc(g, 40 + k * 43 % 180, 50 + k * 39 + Math.sin((40 + k * 43 % 180) / 26 + k * .7) * 15, 15, '#fff'); } },
  join(g) { for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) { const hit = r === 1 || r === 3; box(g, 14 + c * 46, 30 + r * 41, 38, 32, hit ? '#fff' : INKS); box(g, 158 + c * 46, 30 + r * 41, 38, 32, hit ? '#fff' : INKS); if (hit && !c) { g.lineWidth = 8; line(g, [[104, 46 + r * 41], [152, 46 + r * 41]]); } } },
  forest(g) { g.lineWidth = 8; const t = (x, y, w, d) => { if (d) for (const s of [-1, 1]) { line(g, [[x, y], [x + s * w, y + 62]]); t(x + s * w, y + 62, w / 2, d - 1); } disc(g, x, y, d ? 13 : 11, d ? INKS : '#fff'); }; t(128, 32, 62, 3); },
  prompt(g) { box(g, 10, 36, 236, 184, INKS); g.strokeStyle = '#fff'; g.lineWidth = 17; g.lineCap = 'round'; line(g, [[52, 92], [92, 126], [52, 160]]); line(g, [[116, 164], [176, 164]]); }
};
const INKS = '#1a0d0a';
const line = (g, p) => { g.beginPath(); p.forEach(q => g.lineTo(...q)); g.stroke(); };
const arc = (g, x, y, r, a, b) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); };
const tip = (g, x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = INKS; g.beginPath(); g.moveTo(4, 0); g.lineTo(-16, -12); g.lineTo(-16, 12); g.fill(); g.restore(); };

export function glyph(name, n) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d', { willReadFrequently: true }); g.strokeStyle = INKS; g.lineJoin = 'round';
  DRAW[name](g);
  const d = g.getImageData(0, 0, 256, 256).data, on = [], s = make(n);
  for (let i = 0; i < 65536; i++) if (d[i * 4 + 3] > 128) on.push(i);
  for (let i = 0; i < n; i++) {
    const k = on[Math.random() * on.length | 0], back = i % 3 === 0;
    put(s.pos, i, (k % 256 + Math.random()) / 256 - .5, .5 - ((k >> 8) + Math.random()) / 256, back ? -.07 * Math.random() : .0);
    const q = back ? .55 : 1; put(s.col, i, d[k * 4] / 255 * q, d[k * 4 + 1] / 255 * q, d[k * 4 + 2] / 255 * q);
  }
  return s;
}
