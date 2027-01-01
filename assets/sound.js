/* Every sound is made here, as it plays. No audio files. Silent until the visitor asks for it. */
const NOTES = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];
const CHORD = { hero: [2, 5, 7], globe: [3, 6, 8], globelow: [1, 4], fleet: [0, 3], channel: [1, 4, 6], channelside: [1, 3], ternary: [2, 4, 7], glyph: [3, 5], king: [0, 4, 6], end: [2, 5, 7, 9] };

export function createSound() {
  let ac = null, dry, room, white, on = false, loop = null, lastTick = 0;
  const now = () => ac.currentTime, live = () => on && ac && ac.state === 'running';

  function build() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; limit.connect(ac.destination);
    dry = ac.createGain(); dry.gain.value = 1.15; dry.connect(limit);
    const len = ac.sampleRate * 1.9, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    const verb = ac.createConvolver(); verb.buffer = ir; room = ac.createGain(); room.gain.value = .32; room.connect(verb).connect(limit);
    white = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const w = white.getChannelData(0); for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  }
  const env = (peak, t, a, d, pan = 0, wet = .5) => {
    const g = ac.createGain(), p = ac.createStereoPanner(), s = ac.createGain();
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d);
    p.pan.value = Math.max(-1, Math.min(1, pan)); s.gain.value = wet; g.connect(p); p.connect(dry); p.connect(s).connect(room); return g;
  };
  const tone = (f, { at = 0, a = .004, d = .3, v = .2, to, type = 'sine', pan, wet } = {}) => {
    const t = now() + at, o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d);
    o.connect(env(v, t, a, d, pan, wet)); o.start(t); o.stop(t + a + d + .05);
  };
  const hiss = ({ at = 0, a = .01, d = .4, v = .2, from = 800, to = 800, q = 1, type = 'bandpass', pan, wet } = {}) => {
    const t = now() + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = white; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + a + d); s.connect(f).connect(env(v, t, a, d, pan, wet)); s.start(t, Math.random()); s.stop(t + a + d + .05);
  };
  const mallet = (f, at = 0, v = .16, pan = 0) => { tone(f, { at, d: .55, v, pan }); tone(f * 3.98, { at, d: .07, v: v * .35, pan }); };
  // Thousands of points moving: a handful of sand
  const sand = (at, span, count, rise) => { for (let i = 0; i < count; i++) { const k = Math.random(); tone(1400 + Math.random() * 3600 + (rise ? k : 1 - k) * 1800, { at: at + k * span, a: .001, d: .016 + Math.random() * .02, v: .012 + Math.random() * .02, pan: Math.random() * 1.8 - .9, wet: .3 }); } };

  const endLoop = () => { if (!loop) return; const l = loop; loop = null; l.out.gain.cancelScheduledValues(now()); l.out.gain.setTargetAtTime(0, now(), .12); setTimeout(() => l.src.forEach(s => s.stop()), 900); };
  const osc = (type, f, to, src) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); src.push(o); return o; };

  /* The fleet: a yard of engines, and the one under your finger, louder. The stopped one makes no sound. */
  function engines() {
    const out = ac.createGain(), src = [], yard = ac.createGain(), near = ac.createGain(), low = ac.createBiquadFilter(), body = ac.createBiquadFilter(), chop = ac.createGain();
    out.gain.value = 0; out.connect(dry); out.gain.setTargetAtTime(1, now(), .5);
    low.type = 'lowpass'; low.frequency.value = 260; yard.gain.value = .034; low.connect(yard).connect(out);
    const n = ac.createBufferSource(); n.buffer = white; n.loop = true; n.connect(low); n.start(); src.push(n);
    for (const f of [41, 47.5, 53, 62]) osc('sawtooth', f, low, src);
    body.type = 'lowpass'; body.frequency.value = 620; near.gain.value = 0; body.connect(chop).connect(near).connect(out); chop.gain.value = .55;
    const a = osc('sawtooth', 55, body, src), b = osc('square', 27.5, body, src), depth = ac.createGain(); depth.gain.value = .45; depth.connect(chop.gain); const lfo = osc('square', 13, depth, src);
    return { out, src, kind: 'engines', near(m, close, dead) {
      const t = now(), f = 48 + m * 7 % 17; a.frequency.setTargetAtTime(f, t, .02); b.frequency.setTargetAtTime(f / 2, t, .02); lfo.frequency.setTargetAtTime(11 + m * 5 % 6, t, .02);
      near.gain.setTargetAtTime(dead ? 0 : close * .1, t, .025); yard.gain.setTargetAtTime(close > .2 ? (dead ? .003 : .014) : .034, t, .04);
    }, calm() { near.gain.setTargetAtTime(0, now(), .05); yard.gain.setTargetAtTime(.01, now(), .4); } };
  }
  /* The channel: a clear chord, buried under as much hiss as there are wrong points */
  function channel() {
    const out = ac.createGain(), src = [], pad = ac.createGain(), dirt = ac.createGain(), hp = ac.createBiquadFilter();
    out.gain.value = 0; out.connect(dry); out.connect(room); out.gain.setTargetAtTime(1, now(), .3); pad.connect(out); pad.gain.value = .02;
    hp.type = 'highpass'; hp.frequency.value = 1100; const n = ac.createBufferSource(); n.buffer = white; n.loop = true; n.connect(hp).connect(dirt).connect(out); dirt.gain.value = 0; n.start(); src.push(n);
    const tones = [220, 329.63, 440, 554.37].map(f => osc('triangle', f, pad, src));
    return { out, src, kind: 'channel', set(bad) {
      const t = now(), h = Math.min(.1, .004 + bad * .11);
      for (const g of [dirt.gain, pad.gain]) g.cancelScheduledValues(t);
      dirt.gain.setTargetAtTime(h, t, .12); dirt.gain.setTargetAtTime(h * .3, t + 2.2, 1.4);
      pad.gain.setTargetAtTime(.05 * (1 - bad * .75), t, .2); pad.gain.setTargetAtTime(.014, t + 2.2, 1.6);
      tones.forEach((o, i) => o.detune.setTargetAtTime(bad * (i % 2 ? 90 : -120), t, .15));
    } };
  }

  const api = {
    get on() { return on; },
    async set(v) {
      on = v;
      if (v) { if (!ac) build(); await ac.resume(); mallet(NOTES[5], 0, .14); mallet(NOTES[7], .09, .14); mallet(NOTES[9], .18, .14); }
      else if (ac) { endLoop(); setTimeout(() => { if (!on) ac.suspend(); }, 400); }
    },
    sleep(hidden) { if (ac && on) hidden ? ac.suspend() : ac.resume(); },
    scene(name) {
      if (!live()) return;
      const keep = name === 'rest' || (loop && loop.kind === 'channel' && name === 'channel'); if (!keep || name === 'rest') endLoop();
      if (name !== 'rest') {
        hiss({ a: .18, d: .6, v: .07, from: 260, to: 2400, q: .8, pan: -.5 }); hiss({ at: .1, a: .2, d: .6, v: .05, from: 2400, to: 420, q: .8, pan: .5 });
        sand(.05, .8, 46, true); (CHORD[name] || []).forEach((i, k) => mallet(NOTES[i], .42 + k * .085, .1, k * .4 - .4));
      }
      if (name === 'fleet') loop = engines(); if (name === 'channel') loop = loop || channel();
    },
    pop() {
      if (!live()) return;
      tone(150, { to: 38, d: .42, v: .55, wet: .3 }); hiss({ a: .002, d: .5, v: .32, from: 5200, to: 240, q: .6, type: 'lowpass' }); tone(420, { to: 1500, d: .09, v: .08, type: 'triangle' });
      sand(.02, .55, 70, false); hiss({ at: .75, a: .7, d: .09, v: .1, from: 300, to: 3200, q: 1.2 }); sand(.8, .75, 60, true);
      mallet(NOTES[2], 1.6, .13); mallet(NOTES[7], 1.6, .1); tone(95, { at: 1.58, to: 60, d: .16, v: .3 });
    },
    pin(km) {
      if (!live()) return;
      tone(900, { to: 180, d: .12, v: .28 }); hiss({ a: .001, d: .04, v: .12, from: 2600, to: 900 });
      if (km === null) { mallet(NOTES[5], .2); mallet(NOTES[7], .32); return; }
      const far = Math.min(1, km / 12000), t = .25 + far * .8; tone(260, { at: .14, a: .05, d: t, to: 260 + 900 * far, v: .07, type: 'triangle' });
      (km < 500 ? [5, 7, 9, 10] : km < 3000 ? [5, 7, 9] : [6, 4]).forEach((i, k) => mallet(NOTES[i], .2 + t + k * .1, .15));
    },
    tick() { if (!live() || now() - lastTick < .028) return; lastTick = now(); tone(2100, { a: .001, d: .018, v: .05, wet: .1 }); },
    click() { if (!live()) return; tone(520, { to: 300, a: .001, d: .05, v: .13, wet: .15 }); },
    near(m, close, dead) { if (live() && loop?.kind === 'engines') loop.near(m, close, dead); },
    wrong() { if (!live()) return; for (let i = 0; i < 5; i++) tone(64 + i * 9, { at: i * .055, d: .07, v: .13, type: 'sawtooth', wet: .1 }); },
    found() {
      if (!live()) return; if (loop?.kind === 'engines') loop.calm();
      tone(1046, { d: .12, v: .1, type: 'triangle' }); tone(1046, { at: .16, d: .12, v: .1, type: 'triangle' }); [5, 7, 8, 10].forEach((i, k) => mallet(NOTES[i], .36 + k * .09, .15));
    },
    channel(bad) { if (live() && loop?.kind === 'channel') loop.set(bad); },
    /* Ternary, for the ears: a soft chord forced through n loudness levels. At 3 the wave can only be −1, 0 or 1. */
    quant(n) {
      if (!live()) return;
      const t = now(), mix = ac.createGain(), step = ac.createWaveShaper(), curve = new Float32Array(4097); mix.gain.value = .33;
      for (let i = 0; i < 4097; i++) curve[i] = Math.round((i / 2048 - 1) * (n - 1) / 2) / ((n - 1) / 2);
      step.curve = curve; const e = env(n < 6 ? .1 : .16, t, .01, 1.1, 0, .35); mix.connect(step).connect(e);
      [261.63, 329.63, 392].forEach((f, k) => { const o = ac.createOscillator(); o.frequency.value = f; o.connect(mix); o.start(t + k * .05); o.stop(t + 1.2); });
    },
    note(i) { if (!live()) return; mallet(NOTES[2 + i], 0, .17, i / 3 - 1); sand(.02, .35, 20, true); },
    wood() { if (!live()) return; tone(210, { to: 120, d: .09, v: .4, wet: .6 }); hiss({ a: .001, d: .03, v: .18, from: 1500, to: 600 }); },
    /* For tests: loudest sample, loudness and share of hiss over the next ms */
    async meter(ms) {
      if (!live()) return null; const a = ac.createAnalyser(), d = new Float32Array(2048), t0 = performance.now(); a.fftSize = 2048; dry.connect(a); let peak = 0, rms = 0, sum = 0, diff = 0;
      while (performance.now() - t0 < ms) { await new Promise(r => setTimeout(r, 20)); a.getFloatTimeDomainData(d); let e = 0; for (let i = 1; i < 2048; i++) { peak = Math.max(peak, Math.abs(d[i])); e += d[i] * d[i]; diff += (d[i] - d[i - 1]) ** 2; } sum += e; rms = Math.max(rms, Math.sqrt(e / 2048)); }
      dry.disconnect(a); return { peak: +peak.toFixed(2), rms: +rms.toFixed(3), hiss: +(diff / (sum || 1)).toFixed(3) };
    }
  };
  return api;
}
