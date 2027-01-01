import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Box3, Vector3, DirectionalLight, PMREMGenerator, ACESFilmicToneMapping,
  BufferGeometry, BufferAttribute, DynamicDrawUsage, Points, ShaderMaterial, GLTFLoader, RoomEnvironment, MeshoptDecoder
} from './vendor/three-r188.min.js';

/* One cloud of points on springs. Give it a shape and it goes there.
   When the shape is the head, and the machine can take it, the real model fades in on top. */
export function createStage({ n, calm, phone }) {
  const canvas = document.createElement('canvas'); canvas.id = 'gl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: !phone, powerPreference: 'high-performance' });
  if (!gl) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');

  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
  let ratio = Math.min(devicePixelRatio, phone ? 2 : 1.5); renderer.setPixelRatio(ratio);
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, .1, 60), group = new Group();
  const DIST = 6, VH = 2 * DIST * Math.tan(12 * Math.PI / 180);
  camera.position.z = DIST; scene.add(group);

  const P = new Float32Array(n * 3), V = new Float32Array(n * 3), OUT = new Float32Array(n * 3), C = new Float32Array(n * 3), NOR = new Float32Array(n * 3);
  const stiff = Float32Array.from({ length: n }, () => .45 + Math.random() * .75);
  for (let i = 0; i < n * 3; i++) P[i] = (Math.random() - .5) * 3.2;
  const geo = new BufferGeometry(), attr = a => new BufferAttribute(a, 3).setUsage(DynamicDrawUsage);
  geo.setAttribute('position', attr(OUT)); geo.setAttribute('aCol', attr(C)); geo.setAttribute('aNor', attr(NOR));
  const uni = { uSize: { value: 4 }, uDist: { value: DIST } };
  const dots = new ShaderMaterial({
    uniforms: uni,
    vertexShader: `attribute vec3 aCol, aNor; varying vec3 vCol; uniform float uSize, uDist;
      void main(){ vCol = aCol; vec4 v = modelViewMatrix * vec4(position, 1.);
        float l = length(aNor), f = l < .1 ? 1. : dot(normalize(mat3(modelViewMatrix) * aNor), normalize(-v.xyz));
        gl_PointSize = uSize * uDist / -v.z * smoothstep(-.12, .3, f);
        gl_Position = gl_PointSize < .3 ? vec4(2., 2., 2., 1.) : projectionMatrix * v; }`,
    fragmentShader: `varying vec3 vCol; void main(){ if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(vCol, 1.); }`
  });
  const cloud = new Points(geo, dots); cloud.frustumCulled = false; group.add(cloud);

  // A few extra points for pins and the line between them
  const extraGeo = new BufferGeometry(), extra = new Points(extraGeo, new ShaderMaterial({ uniforms: { uSize: { value: 8 }, uDist: { value: DIST } }, vertexShader: dots.vertexShader, fragmentShader: dots.fragmentShader }));
  extra.visible = false; extra.frustumCulled = false; group.add(extra);

  let shape = null, moved = 0, W = 1, H = 1;
  const at = { x: 0, y: 0, s: 1, rx: 0, ry: 0, size: .007 }, goal = { ...at }, spin = { rx: 0, ry: 0 };
  const api = { canvas, group, n, paused: calm, shake: null, solidWanted: false, busy: () => moved < 1.1 };

  api.resize = () => { W = innerWidth; H = canvas.clientHeight || innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); };
  api.place = (g, now) => { Object.assign(goal, g); if (now) Object.assign(at, goal); };
  api.goal = goal; api.at = at; api.px = v => v / H * VH;
  api.height = () => H;

  api.go = (next, kick = 0) => {
    if (next === shape) return;
    shape = next; NOR.set(next.nor); geo.attributes.aNor.needsUpdate = true; moved = 0;
    if (api.paused) { P.set(next.pos); V.fill(0); C.set(next.col); return; }
    if (kick) for (let i = 0; i < n; i++) {
      const j = i * 3, a = Math.random() * 6.28, b = kick * Math.random();
      V[j] += Math.cos(a) * b - P[j + 1] * kick; V[j + 1] += Math.sin(a) * b + P[j] * kick; V[j + 2] += (Math.random() - .5) * b * 2;
    }
  };
  api.burst = force => { if (api.paused) return; moved = 0; for (let j = 0; j < n * 3; j += 3) { const q = force * (.3 + Math.random()); V[j] += P[j] * q; V[j + 1] += P[j + 1] * q; V[j + 2] += P[j + 2] * q; } };
  api.pins = (pts, col) => { extra.visible = !!pts; if (!pts) return; extraGeo.setAttribute('position', new BufferAttribute(new Float32Array(pts.flat()), 3)); extraGeo.setAttribute('aCol', new BufferAttribute(new Float32Array(col.flat()), 3)); extraGeo.setAttribute('aNor', new BufferAttribute(new Float32Array(pts.length * 3), 3)); };
  api.project = (x, y, z) => { const v = new Vector3(x, y, z).applyMatrix4(group.matrixWorld).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };

  // Pointer in the cloud's own space, as a ray
  const ro = new Vector3(), rd = new Vector3();
  api.ray = (x, y) => {
    group.updateMatrixWorld();
    const inv = group.matrixWorld.clone().invert();
    ro.copy(camera.position).applyMatrix4(inv);
    rd.set(x / W * 2 - 1, 1 - y / H * 2, .5).unproject(camera).applyMatrix4(inv).sub(ro).normalize();
    return { ro, rd };
  };
  let wind = null;
  api.wind = (x, y, dx, dy) => { const s = Math.min(1, Math.hypot(dx, dy) / 40); if (s > .04) wind = { x, y, dx: dx / H * VH / at.s, dy: -dy / H * VH / at.s, s }; };

  /* The real head */
  let model = null, solid = 0; const melt = { value: 1 }, foot = { value: phone ? .17 : .11 };
  // The size of the full model. The phone copy has fewer strands of hair, so it must not measure itself.
  const BOX = new Box3(new Vector3(-.241878, 0, -.190292), new Vector3(.237369, .707215, .333331));
  api.loadModel = async file => {
    if (software) return;
    const pm = new PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5; pm.dispose();
    const key = new DirectionalLight(0xfff0e0, 2.1), fill = new DirectionalLight(0xffffff, .9); key.position.set(-2, 1.8, 3); fill.position.set(3, 1, 1); scene.add(key, fill);
    const { scene: m } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL(file, import.meta.url).href);
    m.updateMatrixWorld(true); const b = BOX, size = b.getSize(new Vector3()), mid = b.getCenter(new Vector3());
    m.scale.setScalar(1 / size.y); m.position.copy(mid).multiplyScalar(-1 / size.y);
    m.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const e = o.matrixWorld.elements, k = e[5] / size.y, cell = { value: 110 * k }, tall = { value: k }, base = { value: (e[13] - b.min.y) / size.y };
      o.material.onBeforeCompile = s => {
        s.uniforms.uMelt = melt; s.uniforms.uCell = cell; s.uniforms.uTall = tall; s.uniforms.uBase = base; s.uniforms.uFoot = foot;
        s.vertexShader = 'varying vec3 vMelt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMelt = position;');
        s.fragmentShader = 'varying vec3 vMelt; uniform float uMelt, uCell, uTall, uBase, uFoot;\n' + s.fragmentShader.replace('void main() {', `void main() {
          vec3 q = floor(vMelt * uCell); float h = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float up = clamp(vMelt.y * uTall + uBase, 0., 1.);
          if (uMelt > .001 && h * .45 + up * .55 < uMelt) discard;
          if (up < uFoot * h) discard;`);
      };
    });
    m.visible = false; group.add(m);
    m.visible = true; await renderer.compileAsync(scene, camera); m.visible = false;
    model = m;
  };

  let slow = 0;
  api.frame = (dt, t) => {
    moved += dt;
    const hold = api.paused, e = k => hold ? 1 : 1 - Math.exp(-dt * k);
    for (const k of ['x', 'y', 's', 'size']) at[k] += (goal[k] - at[k]) * e(5);
    for (const k of ['rx', 'ry']) { if (hold) { at[k] = goal[k]; spin[k] = 0; } else { spin[k] += (goal[k] - at[k]) * 46 * dt; spin[k] *= Math.exp(-8.5 * dt); at[k] += spin[k] * dt; } }
    group.position.set(at.x, at.y, 0); group.scale.setScalar(at.s); group.rotation.set(at.rx, at.ry, 0); group.updateMatrixWorld();

    const want = model && api.solidWanted && moved > 1.15 ? 1 : 0;
    solid = hold ? want : Math.max(0, Math.min(1, solid + Math.sign(want - solid) * dt * (want ? 1.15 : 3.2)));
    if (model) { model.visible = solid > 0; melt.value = 1 - solid; }
    cloud.visible = solid < 1;

    if (shape && cloud.visible) {
      const T = shape.pos, TC = shape.col, K = 62 * dt, D = Math.exp(-10.5 * dt), c = hold ? 1 : 1 - Math.exp(-5.5 * dt);
      let w = null;
      if (wind && !hold && !model?.visible) { const r = api.ray(wind.x, wind.y); w = { ox: r.ro.x, oy: r.ro.y, oz: r.ro.z, dx: r.rd.x, dy: r.rd.y, dz: r.rd.z, s: wind.s, r: .11 }; }
      if (hold) { P.set(T); C.set(TC); } else for (let i = 0, j = 0; i < n; i++, j += 3) {
        const k = K * stiff[i];
        if (w) {
          const ax = P[j] - w.ox, ay = P[j + 1] - w.oy, az = P[j + 2] - w.oz, along = ax * w.dx + ay * w.dy + az * w.dz;
          const px = ax - along * w.dx, py = ay - along * w.dy, pz = az - along * w.dz, d2 = px * px + py * py + pz * pz;
          if (d2 < w.r * w.r) { const d = Math.sqrt(d2) + 1e-4, f = (1 - d / w.r) * w.s * 1.5 / d; V[j] += px * f; V[j + 1] += py * f; V[j + 2] += pz * f; }
        }
        V[j] = (V[j] + (T[j] - P[j]) * k) * D; V[j + 1] = (V[j + 1] + (T[j + 1] - P[j + 1]) * k) * D; V[j + 2] = (V[j + 2] + (T[j + 2] - P[j + 2]) * k) * D;
        P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
        C[j] += (TC[j] - C[j]) * c; C[j + 1] += (TC[j + 1] - C[j + 1]) * c; C[j + 2] += (TC[j + 2] - C[j + 2]) * c;
      }
      OUT.set(P);
      const sh = api.shake;
      if (sh && !hold) {
        const a = sh.amp * Math.min(1, Math.max(0, moved - .7));
        for (let i = 0; i < n; i++) { const m = sh.owner[i]; if (m === sh.dead) continue; OUT[i * 3 + 1] += Math.sin(t * 46 + m * 1.7) * a; OUT[i * 3] += Math.sin(t * 39 + m * 2.3) * a * .5; }
      }
      geo.attributes.position.needsUpdate = geo.attributes.aCol.needsUpdate = true;
    }
    wind = null;
    uni.uSize.value = at.size * at.s / VH * H * ratio; extra.material.uniforms.uSize.value = uni.uSize.value * 1.9;
    renderer.render(scene, camera);

    // If frames run long, lower the resolution; then let go of the real model and keep the points.
    slow = dt > .03 && !document.hidden ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 24) { slow = 0; if (ratio > 1) { ratio = Math.max(1, ratio * .75); api.resize(); } else if (model) { group.remove(model); model = null; solid = 0; } }
  };
  canvas.addEventListener('webglcontextlost', () => { canvas.remove(); document.documentElement.classList.add('flat'); api.dead = true; });
  return api;
}
