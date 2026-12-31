// Everything here is an enhancement. The page is complete without it.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 899px)');
const pin = matchMedia('(min-width: 900px) and (min-height: 640px)');
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

if (!calm) {
  document.documentElement.classList.add('js');
  const scenes = [game(), fleet(), hours()].filter(Boolean);
  let queued = false;
  const draw = () => { queued = false; scenes.forEach(s => s.draw()); };
  const measure = () => { scenes.forEach(s => s.measure()); draw(); };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(draw); } }, { passive: true });
  addEventListener('resize', measure);
  document.fonts.ready.then(measure);
  // Late images can move everything below them.
  new ResizeObserver(measure).observe(document.body);
  measure();
}

/* A scene turns scroll into a position between its steps: 0, 1, 2, with a rest at each one. */
function scene(id, render, pinned = 0) {
  const root = document.getElementById(id);
  if (!root) return null;
  const steps = [...root.querySelectorAll('.steps > li')];
  let marks = [], shown = -1, still = false;
  return {
    measure() {
      // On a phone the picture covers the top of the screen, so the reading line sits lower.
      const line = innerHeight * (small.matches ? 0.76 : 0.55);
      still = pinned && !small.matches && !pin.matches;
      if (pinned && pin.matches) {
        // The picture is pinned for the whole track, so divide the track evenly.
        const top = root.getBoundingClientRect().top + scrollY, run = root.offsetHeight - innerHeight;
        marks = Array.from({ length: pinned }, (_, i) => top + run * i / (pinned - 0.5));
      } else marks = steps.map(s => s.getBoundingClientRect().top + scrollY + s.offsetHeight / 2 - line);
      shown = -1;
    },
    draw() {
      let at = 0;
      for (let i = 1; i < marks.length; i++) {
        const span = (marks[i] - marks[i - 1]) * 0.65;
        at += clamp01((scrollY - marks[i] + span) / span);
      }
      // A wide window too short to pin: show the end state.
      if (still) at = pinned - 1;
      if (at === shown) return;
      shown = at;
      const now = render(root, at);
      if (pinned) steps.forEach((s, i) => s.classList.toggle('now', i === now));
    }
  };
}

/* The game: a camera over a real round. The whole screen, the face, the pin, then the answer. */
function game() {
  // Shots are [centre x, centre y, width], as fractions of the capture.
  const WIDE = [[.5, .5, 1], [.225, .33, .45], [.675, .30, .65], [.5, .5, 1]];
  const TALL = [[.5, .33, 1], [.5, .64, 1], [.5, .64, 1]];
  return scene('round', (root, at) => {
    const screen = root.querySelector('.screen'), cam = root.querySelector('.cam');
    const shots = small.matches ? TALL : WIDE, end = shots.length - 1;
    const i = Math.min(end - 1, Math.floor(at)), t = smooth(at - i);
    const [cx, cy, cw] = shots[i].map((v, k) => mix(v, shots[i + 1][k], t));
    const w = screen.clientWidth, h = screen.clientHeight;
    const imgH = w * (small.matches ? 1080 / 740 : 1336 / 2408);
    const s = 1 / cw;
    const x = Math.min(0, Math.max(w - w * s, w / 2 - cx * w * s));
    const y = Math.min(0, Math.max(h - imgH * s, h / 2 - cy * imgH * s));
    cam.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    root.querySelector('.answer').style.opacity = clamp01((at - end + 0.75) / 0.35);
    return Math.max(0, Math.round(at) - (end - 2));
  }, 4);
}

/* The fleet: one lamp goes out, then the dashboard points at it. */
function fleet() {
  return scene('fleet', (root, at) => (root.dataset.step = at < 0.5 ? 0 : at < 1.5 ? 1 : 2), 3);
}

/* The hour grid: 6 rows of 8. The estimate is only ever outlined. */
function hours() {
  const rows = document.getElementById('on-rows'), part = document.getElementById('on-part');
  return scene('hours', (root, at) => {
    const n = Math.round(mix(48, 0, clamp01((at - 1) / 0.8)));
    root.classList.toggle('arrived', at > 1.5);
    rows.setAttribute('height', Math.floor(n / 8) * 20);
    part.setAttribute('y', Math.floor(n / 8) * 20);
    part.setAttribute('width', (n % 8) * 20);
  });
}

/* The head. It looks at the headline, turns to face you, and comes back at the end. */
const START = -0.42, END = 0.75;
const boxes = ['head', 'head-end'].map(id => document.getElementById(id));
function yawAt(box) {
  if (box === boxes[0]) {
    const me = box.closest('section');
    return mix(START, END, smooth(clamp01(scrollY / Math.max(1, me.offsetHeight - innerHeight))));
  }
  const r = box.getBoundingClientRect();
  return mix(END, START, smooth(clamp01((innerHeight - r.top) / r.height)));
}

const lean = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''));
const desk = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)').matches;
if (!calm && !lean) {
  const start = () => (window.requestIdleCallback || (f => setTimeout(f, 300)))(() => {
    const is3d = on => document.documentElement.classList.toggle('is-3d', on);
    if (desk) import('./head.js')
      .then(m => m.mount(boxes, yawAt, { onRetire: () => { is3d(false); frames(); } }))
      .then(ok => { if (ok) is3d(true); else frames(); })
      .catch(frames);
    else frames();
  });
  if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
}

/* Phones, and desktops without a usable GPU: 16 rendered frames of the same turn. No model, no WebGL. */
function frames() {
  const COLS = 4, COUNT = 16, W = 520, H = 572;
  const sheet = new Image();
  sheet.src = new URL('./head-turn.webp', import.meta.url).href;
  sheet.decode().then(() => {
    const views = boxes.map(box => {
      const c = document.createElement('canvas');
      c.width = W; c.height = H; c.setAttribute('aria-hidden', 'true'); c.style.pointerEvents = 'none';
      return { box, c, g: c.getContext('2d'), f: -1 };
    });
    let queued = false;
    const draw = () => {
      queued = false;
      for (const v of views) {
        const r = v.box.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const f = Math.round(clamp01((yawAt(v.box) - START) / (END - START)) * (COUNT - 1));
        if (f === v.f) continue;
        v.f = f;
        v.g.clearRect(0, 0, W, H);
        v.g.drawImage(sheet, (f % COLS) * W, Math.floor(f / COLS) * H, W, H, 0, 0, W, H);
        // Keep the sharper still for the resting pose.
        v.c.style.visibility = f ? 'visible' : 'hidden';
        if (!v.c.parentNode) v.box.append(v.c);
        v.box.classList.toggle('live', f > 0);
      }
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(draw); } }, { passive: true });
    draw();
  }).catch(() => { /* the still image stays */ });
}
