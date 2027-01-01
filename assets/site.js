// The page reads fine without any of this.
import { createStage } from './stage.js';
import * as shapes from './shapes.js';
import { createSound } from './sound.js';

const $ = id => document.getElementById(id), root = document.documentElement;
const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 899px)').matches;
const weak = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const fmt = v => v.toLocaleString('en-GB');
const N = phone ? 26000 : 36000;

const BG = { blue: '#62b1f6', green: '#0c4a3a', yellow: '#ffc21c', ink: '#0d0e13', white: '#ffffff', tomato: '#ff5b3a', mint: '#bfe9d3' };
/* On a phone the picture needs the room, so the longer reading moves to a screen of its own. */
if (phone) for (const p of document.querySelectorAll('.panel.long')) {
  const more = p.querySelectorAll('.more'); if (!more.length) continue;
  const s = document.createElement('section'), box = document.createElement('div');
  s.className = 'panel free after'; s.dataset.scene = 'rest'; s.dataset.theme = p.dataset.theme; box.className = 'in';
  more.forEach(el => { if (el.tagName === 'SPAN') { const q = document.createElement('p'); q.className = el.className; q.textContent = el.textContent; el.remove(); el = q; } box.append(el); });
  s.append(box); p.after(s);
}
const panels = [...document.querySelectorAll('.panel')];
const sound = createSound(), buzz = v => { if (!calmQuery.matches) navigator.vibrate?.(v); };
const stage = createStage({ n: N, calm: calmQuery.matches, phone });
const files = stage && Promise.all(['head-points.bin', 'land.bin'].map(f => fetch(new URL('./data/' + f, import.meta.url)).then(r => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); })));

if (!stage) flat(); else files.then(start).catch(flat);
words();

document.querySelectorAll('.in h2').forEach(h => {
  const words = h.textContent.trim().split(/ +/);
  h.replaceChildren(...words.flatMap((t, i) => { const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i); s.textContent = t; return i ? [' ', s] : [s]; }));
});

function flat() { root.classList.add('flat'); const s = () => panels.forEach(p => p.querySelector('.in').style.setProperty('--o', 1)); s(); }

/* Letters that give way to the pointer. The line keeps its full width: what one letter gains, the others lose. */
function words() {
  const all = [...document.querySelectorAll('.word')].map(el => ({ el, letters: [...el.children], w: [...el.children].map(() => 100) }));
  const fit = () => all.forEach(o => { o.letters.forEach(l => l.style.fontStretch = '100%'); o.el.style.fontSize = '100px'; const w = o.letters.reduce((s, l) => s + l.offsetWidth, 0); o.el.style.fontSize = Math.min(100 * (innerWidth * .965) / w, innerHeight * (phone ? .3 : .52)) + 'px'; o.w.fill(100); });
  document.fonts.load('900 20px "Mona Sans"').then(fit); let fitted = innerWidth; addEventListener('resize', () => { if (phone && innerWidth === fitted) return; fitted = innerWidth; fit(); });
  let px = null;
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') px = e.clientX; }, { passive: true });
  words.tick = (dt, t, still) => all.forEach(o => {
    const r = o.el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    const x = px ?? innerWidth * (.5 + .48 * Math.sin(t * .9));
    const pull = o.letters.map((_, i) => still ? 0 : Math.exp(-(((i + .5) / o.letters.length - x / innerWidth) ** 2) / .035));
    const mean = pull.reduce((a, b) => a + b, 0) / pull.length;
    o.letters.forEach((l, i) => { const to = clamp(100 + (pull[i] - mean) * 42, 75, 125), was = o.w[i]; o.w[i] += (to - was) * (1 - Math.exp(-7 * dt)); if (Math.abs(o.w[i] - was) > .02) l.style.fontStretch = o.w[i].toFixed(1) + '%'; });
  });
}

async function start([headBuf, landBuf]) {
  root.classList.add('on'); document.body.append(stage.canvas); stage.resize();
  const head = shapes.head(headBuf, N);
  const S = { head, channel: head, ternary: head };
  // Built when first needed, so the first screen does not wait for them
  const lazy = { globe: () => shapes.globe(new Uint8Array(landBuf), N), king: () => shapes.king(N) };
  const get = k => S[k] ??= lazy[k]();
  let scene = '', glyphName = 'chip', hand = 0, mouse = [0, 0], spinY = -1.9, globeRx = .25, globeHeld = false, fleet = null;

  const M = Math.round;
  // On a phone: the space between the header (or the big word) and the text
  const gap = (w, max, lift = 0) => {
    const box = current.querySelector('.in'), word = current.querySelector('.word'), stick = box.parentElement;
    // Measured from the layout at rest, never from where things are mid-scroll: this also runs while the section slides in
    const big = word && word.firstElementChild;
    const top = word ? parseFloat(getComputedStyle(word).top) + big.getBoundingClientRect().top - word.getBoundingClientRect().top + big.offsetHeight * (1 - lift * .5) : 60, room = box.offsetTop - top - 10, s = Math.min(w * max, room);
    return [w / 2, top + room / 2, s];
  };
  // The whole face stays on screen: the chin sits this far below the middle of the model
  const CHIN = .39;
  const bust = (w, h) => { const s = Math.min(h * .74, w < 1200 ? w * .48 : w); return [w / 2, h * .91 - s * CHIN, s]; };
  const below = w => { const b = current.querySelector('.in'), ratio = phone ? .76 : .3, top = b.offsetTop + b.offsetHeight + (phone ? 12 : 30), room = b.parentElement.clientHeight - top - (phone ? 12 : 36), s = Math.min(w * .93, room / ratio); return [w / 2, top + (phone ? s * ratio : room) / 2, s]; };
  // Behind running text the cloud drops to a tint of the page
  const dim = (k, s, bg, keep) => S[k] ??= { ...s, col: s.col.map((v, i) => bg[i % 3] + (v - bg[i % 3]) * keep) };
  /* Where the cloud sits on each panel: centre x, centre y and height, in pixels */
  const layout = {
    hero: (w, h) => phone ? gap(w, 1.05, .5) : bust(w, h),
    end: (w, h) => phone ? gap(w, 1.05, .5) : bust(w, h),
    globe: (w, h) => phone ? gap(w, .92) : [w * .735, h * .52, Math.min(h * .84, w * .48)],
    globelow: (w, h) => phone ? [w * .9, h * .16, w * .9] : [w * .97, h * .9, h * .9],
    fleet: (w, h) => below(w),
    rest: (w, h) => [w / 2, -h * .3, h * .36],
    channel: (w, h) => phone ? gap(w, 1.1) : [w * .245, h * .53, Math.min(h * .82, w * .46)],
    channelside: (w, h) => phone ? [w * .5, -h * .2, h * .3] : [w * .25, h * .54, Math.min(h * .72, w * .46)],
    ternary: (w, h) => phone ? gap(w, 1.1) : [w * .74, h * .53, Math.min(h * .86, w * .52)],
    glyph: (w, h) => phone ? [w * .5, h * .5, w * .8] : [w * .25, h * .52, Math.min(h * .62, w * .36)],
    king: (w, h) => phone ? gap(w, 1.1) : [w * .74, h * .53, h * .86]
  };
  const sizeOf = { globe: .0068, globelow: .0068, glyph: .0062, king: .0115 };
  const isHead = () => scene === 'hero' || scene === 'end';

  function place(now) {
    const w = innerWidth, h = stage.height(), [x, y, s] = layout[scene](w, h);
    stage.place({ x: stage.px(x - w / 2), y: stage.px(h / 2 - y), s: stage.px(s), size: scene === 'rest' ? stage.goal.size : scene === 'fleet' ? parkFleet().dot : (sizeOf[scene] ?? .0122) * (phone ? 1.32 : 1) }, now);
  }
  function enter(name, now) {
    const from = scene; scene = name; root.dataset.now = name;
    if (from) sound.scene(name);
    if (name === 'rest') { place(now); return; }
    stage.shake = null; stage.solidWanted = isHead(); hand = 0;
    if (from.startsWith('globe') !== name.startsWith('globe')) stage.pins(null);
    if (name.startsWith('globe') && guessed) stage.pins(...guessed);
    place(now);
    const shape = isHead() ? head : name === 'globelow' ? dim('globelow', get('globe'), [.047, .29, .227], .2) : name === 'globe' ? get('globe') : name.startsWith('channel') ? S.channel : name === 'glyph' ? picture(glyphName) : name === 'fleet' ? parkFleet() : get(name);
    stage.go(shape, now ? 0 : .9);
    if (name === 'fleet' && stage.paused) reveal(false);
    if (name === 'channel') paintSound();
    if (name === 'king') setTimeout(() => sound.wood(), 750);
    if (name === 'channel' && !channelSeen) { channelSeen = true; if (!stage.paused) setTimeout(() => { if (touched) return; if (res?.fixed) show(true); else heal = true; }, 2600); else if (res?.fixed) show(true); else heal = true; }
  }
  const picture = k => phone ? dim('p:' + k, S['g:' + k] ??= shapes.glyph(k, N), [1, .357, .227], .16) : S['g:' + k] ??= shapes.glyph(k, N);

  /* ---------- scroll ---------- */
  let current = null;
  const meta = document.querySelector('meta[name=theme-color]');
  function scroll() {
    const h = innerHeight; let active = panels[0];
    for (const p of panels) {
      const r = p.getBoundingClientRect();
      if (r.top < h * .55) active = p;
      const inEl = p.querySelector('.in');
      const a = p === panels[0] ? 1 : clamp((h * .62 - r.top) / (h * .3)), b = p === panels.at(-1) ? 1 : clamp((r.bottom - h * .42) / (h * .3)), o = Math.min(a, b);
      if (inEl._o !== o) { inEl._o = o; inEl.style.setProperty('--o', o.toFixed(3)); }
    }
    if (active === current) return;
    const first = !current; current = active;
    const theme = active.dataset.theme || 'blue';
    root.style.setProperty('--page', BG[theme]); root.style.background = BG[theme]; meta.content = BG[theme];
    root.style.setProperty('--top', theme === 'green' || theme === 'ink' ? '#f4f2ee' : '#0d0e13');
    enter(active.dataset.scene, first && stage.paused);
    if ($('mark')) $('mark').hidden = active.id !== 'fleet' || !found;
  }

  /* ---------- the guess ---------- */
  const HOME = [35.25, -3.94]; let guessed = null;
  const km = (a, b) => { const r = Math.PI / 180, s = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };
  function guess(where) {
    const pts = [], col = [], dot = (ll, c, r0) => { const q = shapes.onSphere(...ll, .512); for (let i = 0; i < 90; i++) { const a = i * 2.4, r = r0 * Math.sqrt(i / 90); pts.push([q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r, q[2] + .004]); col.push(c); } };
    const gold = [1, .76, .11], red = [1, .36, .23];
    let d = null;
    if (where) {
      d = km(where, HOME); dot(where, red, .02);
      const a = shapes.onSphere(...where, 1), b = shapes.onSphere(...HOME, 1), th = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
      if (th > .03) for (let i = 2; i < 79; i++) { const t = i / 80, u = Math.sin((1 - t) * th) / Math.sin(th), v = Math.sin(t * th) / Math.sin(th), r = .512 + Math.sin(t * Math.PI) * .05 * th; pts.push([0, 1, 2].map(k => (a[k] * u + b[k] * v) * r)); col.push(red); }
    }
    sound.pin(d); buzz(d !== null && d < 500 ? [20, 60, 20, 60, 40] : 18);
    dot(HOME, gold, .026); guessed = [pts, col]; stage.pins(pts, col);
    const mid = where ? [(where[0] + HOME[0]) / 2, where[1] + (((HOME[1] - where[1] + 540) % 360) - 180) * .6] : HOME;
    const to = -mid[1] * Math.PI / 180; spinY = to + Math.round((stage.at.ry - to) / 6.28318) * 6.28318; globeRx = clamp(mid[0] * Math.PI / 180, -.5, .7); globeHeld = true;
    $('guess').textContent = d === null ? 'Al Hoceima, on the Mediterranean coast of Morocco.' : d < 150 ? `${fmt(M(d))} km off. That is basically my street: Al Hoceima, Morocco.` : `${fmt(M(d))} km off. I live in Al Hoceima, on the Mediterranean coast of Morocco.`;
    $('giveup').hidden = true; place();
  }
  $('giveup').onclick = () => guess(null);
  function hitGlobe(x, y) {
    const { ro, rd } = stage.ray(x, y), b = ro.dot(rd), c = ro.lengthSq() - .25, q = b * b - c; if (q < 0) return null;
    const p = ro.clone().addScaledVector(rd, -b - Math.sqrt(q)).multiplyScalar(2);
    return [Math.asin(clamp(p.y, -1, 1)) * 57.29578, Math.atan2(p.x, p.z) * 57.29578];
  }

  /* ---------- the fleet ---------- */
  const DEAD = phone ? 70 : 77; let found = false, since = 0, misses = 0;
  function parkFleet() {
    const cols = phone ? 12 : 18, key = cols + 'x';
    if (!fleet || fleet.key !== key) { fleet = shapes.fleet(N, cols, 1 / cols, phone ? .82 : .74); fleet.key = key; }
    stage.shake = { owner: fleet.owner, dead: DEAD, amp: 1 / cols * .035 };
    if (!since) since = performance.now();
    return fleet;
  }
  function reveal(byHand) {
    if (found) return; found = true; if (scene === 'fleet') { sound.found(); buzz([30, 50, 30]); }
    const f = fleet || parkFleet(), col = f.col.slice();
    for (let i = 0; i < N; i++) if (f.owner[i] === DEAD) { col[i * 3] = .9; col[i * 3 + 1] = .12; col[i * 3 + 2] = .08; }
    fleet = { ...f, col }; if (scene === 'fleet') { stage.go(fleet); stage.shake = { owner: fleet.owner, dead: DEAD, amp: 1 / (phone ? 12 : 18) * .035 }; $('mark').hidden = false; }
    $('fleet-say').textContent = byHand ? `Found it, in ${M((performance.now() - since) / 1000)} seconds. Now do that every morning. The dashboard does it at once.` : 'That one. Nobody had to look for it.';
    $('ask').hidden = true;
  }
  $('ask').onclick = () => reveal(false);

  /* ---------- the channel ---------- */
  let worker = null, busy = false, next = null, res = null, repaired = false, heal = false, channelSeen = false, touched = false;
  const lo = [0, 1, 2].map(a => { let m = 9; for (let i = a; i < N * 3; i += 3) m = Math.min(m, head.pos[i]); return m; });
  const hi = [0, 1, 2].map(a => { let m = -9; for (let i = a; i < N * 3; i += 3) m = Math.max(m, head.pos[i]); return m; });
  const sent = new Uint8Array(N * 3); for (let i = 0; i < N * 3; i++) sent[i] = M((head.pos[i] + .5) * 255);
  const lab = document.querySelector('#decoder .lab');
  const dbNow = () => 6 - +$('noise').value;
  function ask() { const db = dbNow(); $('db').textContent = `${db} dB signal`; if (busy) { next = db; return; } busy = true; lab.classList.add('busy'); worker.postMessage({ db }); }
  function paintChannel() {
    if (!res || (repaired && !res.fixed)) { if (repaired && res) lab.classList.add('busy'); return; }
    const bytes = repaired ? res.fixed : res.raw, pos = new Float32Array(N * 3), col = head.col.slice(), nor = head.nor.slice();
    for (let j = 0; j < N * 3; j += 3) {
      const bad = bytes[j] !== sent[j] || bytes[j + 1] !== sent[j + 1] || bytes[j + 2] !== sent[j + 2];
      for (let a = 0; a < 3; a++) pos[j + a] = bytes[j + a] / 255 - .5;
      if (bad) { col[j] = 1; col[j + 1] = .36; col[j + 2] = .24; nor[j] = nor[j + 1] = nor[j + 2] = 0; }
      else for (let a = 0; a < 3; a++) col[j + a] = col[j + a] * .9 + .1;
    }
    S.channel = { pos, col, nor };
    $('bad').textContent = fmt(repaired ? res.fixedWrong : res.rawWrong); $('bad-of').textContent = `of ${fmt(N)} points in the wrong place`;
    if (scene.startsWith('channel')) stage.go(S.channel);
    if (scene === 'channel') paintSound();
  }
  function paintSound() { if (res && (!repaired || res.fixed)) sound.channel((repaired ? res.fixedWrong : res.rawWrong) / N); }
  function show(fixed) { repaired = fixed; $('raw').setAttribute('aria-pressed', !fixed); $('fix').setAttribute('aria-pressed', fixed); paintChannel(); }
  try {
    worker = new Worker(new URL('./channel-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { 
      if (data.raw) { res = { ...data }; if (!repaired) { lab.classList.remove('busy'); paintChannel(); } return; }
      busy = false; lab.classList.remove('busy'); Object.assign(res, data); if (repaired) paintChannel(); if (heal) { heal = false; if (!touched) show(true); } if (next !== null) { next = null; ask(); } };
    worker.onerror = () => { document.querySelector('#decoder .lab').hidden = true; };
    worker.postMessage({ bytes: sent }); ask();
  } catch { document.querySelector('#decoder .lab').hidden = true; }
  $('noise').oninput = () => { touched = true; ask(); };
  $('raw').onclick = () => { touched = true; show(false); }; $('fix').onclick = () => { touched = true; show(true); };

  /* ---------- three values ---------- */
  const LEVELS = [256, 32, 16, 8, 5, 3]; let levelTouched = false;
  function quantise(n) {
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) { const a = i % 3, w = hi[a] - lo[a], q = lo[a] + M((head.pos[i] - lo[a]) / w * (n - 1)) / (n - 1) * w; pos[i] = n > 32 ? head.pos[i] : q + (head.pos[i] - q) * (n === 3 ? .3 : .22); }
    S.ternary = { pos, col: head.col, nor: head.nor }; if (scene === 'ternary') stage.go(S.ternary);
    if (scene === 'ternary') { sound.quant(n); buzz(6); }
    $('lv').textContent = n === 3 ? '3: −1, 0, 1' : n;
  }
  $('levels').oninput = e => { levelTouched = true; quantise(LEVELS[+e.target.value]); };
  const ternaryPanel = $('ternary');
  const autoLevels = () => { // until someone takes the slider, scrolling moves it
    if (levelTouched || scene !== 'ternary') return;
    const r = ternaryPanel.getBoundingClientRect(), k = M(clamp(-r.top / (r.height - innerHeight) * 1.25) * 5);
    if (+$('levels').value !== k) { $('levels').value = k; quantise(LEVELS[k]); }
  };

  /* ---------- small projects ---------- */
  const rows = [...document.querySelectorAll('[data-glyph]')];
  const pick = li => { if (li.classList.contains('on')) return; rows.forEach(r => r.classList.toggle('on', r === li)); glyphName = li.dataset.glyph; if (scene === 'glyph') { stage.go(picture(glyphName), .5); sound.note(rows.indexOf(li)); } };
  pick(rows[0]);
  let hovering = false;
  rows.forEach(li => { li.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && performance.now() - lastScroll > 200) { hovering = true; pick(li); } }); li.addEventListener('pointerleave', () => hovering = false); li.addEventListener('focusin', () => pick(li)); });
  const autoRow = () => { if (scene !== 'glyph' || hovering) return; let best = rows[0], d = 1e9; for (const r of rows) { const b = r.getBoundingClientRect(), q = Math.abs(b.top + b.height / 2 - innerHeight * .5); if (q < d) { d = q; best = r; } } pick(best); };

  /* ---------- hands ---------- */
  const text = 'a,button,input,label,p,h2,h3,li,img';
  let down = null, lastScroll = 0;
  addEventListener('pointerdown', e => { if (!e.target.closest(text)) down = { x: e.clientX, y: e.clientY, far: false, hand, spinY, globeRx }; });
  const look = e => { mouse = [e.clientX / innerWidth - .5, e.clientY / innerHeight - .5]; };
  let relax = 0;
  addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { look(e); listen(e); clearTimeout(relax); relax = setTimeout(() => { mouse = [0, 0]; }, 2200); } if (e.target.closest('a,button')) sound.click(); });
  // Under the pointer: the sound of that truck's engine. The stopped one is silent.
  function listen(e) {
    if (scene !== 'fleet' || !fleet || found || !sound.on) return;
    let best = 0, dist = 1e9; fleet.centres.forEach((c, i) => { const p = stage.project(...c), q = Math.hypot(p[0] - e.clientX, p[1] - e.clientY); if (q < dist) { dist = q; best = i; } });
    sound.near(best, clamp(1.5 - dist / (innerWidth * (phone ? .055 : .03))), best === DEAD);
  }
  // Where the phone says how it is held, the head looks along with it
  if (phone && !calmQuery.matches && typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) {
    let g0 = null, b0 = null;
    addEventListener('deviceorientation', e => {
      if (e.gamma === null || down) return; g0 ??= e.gamma; b0 ??= e.beta; g0 += (e.gamma - g0) * .004; b0 += (e.beta - b0) * .004;
      mouse = [clamp((e.gamma - g0) / 50, -.5, .5), clamp((e.beta - b0) / 50, -.5, .5)];
    }, { passive: true });
  }
  let lastNotch = 0;
  addEventListener('pointermove', e => {
    look(e); listen(e);
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 7) down.far = true;
      if (down.far && scene === 'globe') { spinY = down.spinY + dx / 190; if (e.pointerType === 'mouse') globeRx = clamp(down.globeRx + dy / 260, -.9, .9); globeHeld = true; const notch = M(spinY / .14); if (notch !== lastNotch) { lastNotch = notch; sound.tick(); } } else if (down.far) hand = down.hand + dx / 170;
    } else if (e.pointerType === 'mouse') stage.wind(e.clientX, e.clientY, e.movementX, e.movementY);
  }, { passive: true });
  const up = e => {
    const d = down; down = null; if (!d || d.far || e.type === 'pointercancel') return;
    if (scene === 'globe') { const ll = hitGlobe(e.clientX, e.clientY); if (ll) guess(ll); }
    else if (scene === 'fleet' && fleet && !found) {
      let best = -1, dist = 1e9; fleet.centres.forEach((c, i) => { const p = stage.project(...c), q = Math.hypot(p[0] - e.clientX, p[1] - e.clientY); if (q < dist) { dist = q; best = i; } });
      if (dist > innerWidth * (phone ? .07 : .04)) return;
      if (best === DEAD) reveal(true); else { sound.wrong(); buzz(10); } if (best !== DEAD) $('fleet-say').textContent = ['That one is running. Keep looking.', 'Still running. Look for the one that sits still.', 'Not that one either. This is why there is a dashboard.'][Math.min(2, misses++)];
    } else if (isHead()) { const r = stage.ray(e.clientX, e.clientY), t = -r.ro.dot(r.rd); if (r.ro.clone().addScaledVector(r.rd, t).length() < .48) pop(); }
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  const OUCH = ['Ow.', 'Again? Really?', 'I felt that one.', 'Fine. Now scroll, the good part is below.']; let pokes = 0;
  function pop() { sound.pop(); buzz([12, 40, 8]); $('hint').textContent = OUCH[Math.min(pokes++, 3)]; stage.solidWanted = false; stage.burst(15); setTimeout(() => { stage.solidWanted = isHead(); }, 700); }

  /* ---------- hold still ---------- */
  const still = $('still'), setStill = v => { stage.paused = v; still.setAttribute('aria-pressed', v); still.setAttribute('aria-label', 'Hold still'); still.querySelector('.lbl').textContent = v ? 'Move again' : 'Hold still'; if (v && !found && scene === 'fleet') reveal(false); };
  still.onclick = () => setStill(!stage.paused); setStill(calmQuery.matches); calmQuery.addEventListener('change', e => setStill(e.matches));

  /* ---------- sound ---------- */
  const say = () => { if (!found && !misses) $('fleet-say').textContent = `A running engine shakes. Find the truck that does not, and ${phone ? 'tap' : 'click'} it.${sound.on ? ' You can also hear it: move over them.' : ''}`; };
  const setSound = async v => {
    await sound.set(v); $('sound').setAttribute('aria-pressed', v); $('invite').hidden = v; say();
    try { localStorage.setItem('sound', v ? '1' : ''); } catch { }
    if (v && (scene === 'fleet' || scene === 'channel')) { sound.scene(scene); paintSound(); }
  };
  $('sound').onclick = () => setSound(!sound.on); $('invite').querySelector('button').onclick = () => setSound(true); say();
  document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));
  // Someone who turned it on last time gets it back with their first touch; browsers do not allow it sooner
  try { if (localStorage.getItem('sound')) { const again = e => { removeEventListener('pointerup', again); if (!sound.on && !e.target.closest?.('#sound,#invite')) setSound(true); }; addEventListener('pointerup', again); } } catch { }
  window.__sound = sound;

  /* ---------- run ---------- */
  addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
  let wide = innerWidth; // a phone's address bar changes the height all the time: ignore that
  addEventListener('resize', () => { if (phone && innerWidth === wide) return; wide = innerWidth; stage.resize(); place(); });
  let last = performance.now();
  const loop = now => {
    if (stage.dead) return;
    const dt = Math.min(.04, (now - last) / 1000), t = now / 1000; last = now;
    scroll(); autoLevels(); autoRow();
    const g = stage.goal, move = stage.paused ? 0 : 1;
    if (scene === 'hero' && !phone && move) { // scrolling pushes in on the head before it breaks apart
      const [, y, s] = layout.hero(innerWidth, stage.height()), p = clamp(scrollY / (innerHeight * .7)), k = 1 + p * p * .2;
      g.s = stage.px(s * k); g.y = stage.px(stage.height() / 2 - y + s * (k - 1) * CHIN);
    }
    if (scene === 'fleet') { // the trucks drive in with their text
      const [, y] = layout.fleet(innerWidth, stage.height()); g.y = stage.px(stage.height() / 2 - y - current.querySelector('.stick').getBoundingClientRect().top);
      if (!stage.busy()) stage.at.y = g.y;
    }
    if (isHead()) { g.ry = mouse[0] * 1.15 * move + hand + (phone ? Math.sin(t * .6) * .26 * move : 0); g.rx = mouse[1] * .4 * move; }
    else if (scene.startsWith('globe')) { if (!globeHeld && !down) spinY += dt * .16 * move; g.ry = spinY; g.rx = globeRx; }
    else if (scene === 'king') { g.ry = t * .5 * move + hand; g.rx = .12; }
    else if (scene === 'fleet') { g.ry = 0; g.rx = 0; }
    else if (scene === 'glyph') { g.ry = (.35 * Math.sin(t * .6) + mouse[0] * .5) * move + hand; g.rx = mouse[1] * .3 * move; }
    else { g.ry = (scene === 'ternary' ? -.35 : .35) + (Math.sin(t * .5) * .22 + mouse[0] * .6) * move + hand; g.rx = mouse[1] * .25 * move; }
    stage.frame(dt, t); words.tick(dt, t, stage.paused);
    if (scene === 'fleet' && found && fleet) { const [x, y] = stage.project(...fleet.centres[DEAD]); $('mark').style.translate = `${x}px ${y}px`; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // 16 MB of real head, after everything else, where there is a GPU and a connection for it
  // Phones get a 3 MB copy of it with fewer hairs
  const model = phone ? './yazid-head-light.glb' : './yazid-head-hair-v3.glb';
  if (!weak && !(navigator.deviceMemory < 3)) (window.requestIdleCallback || setTimeout)(() => stage.loadModel(model).catch(() => {}));
}
