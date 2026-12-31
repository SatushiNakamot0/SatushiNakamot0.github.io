import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Box3, Vector3, DirectionalLight,
  PMREMGenerator, ACESFilmicToneMapping, GLTFLoader, RoomEnvironment, MeshoptDecoder
} from './vendor/three-r188.min.js';

const LIMIT = { yaw: 1.25, pitch: 0.28 };

/* boxes: the places the head appears. Only one is ever on screen, so one canvas moves between them.
   yawAt(box): where the head should look for the current scroll position. */
export async function mount(boxes, yawAt, { still = false, onRetire = () => {} } = {}) {
  const canvas = document.createElement('canvas');
  // Refuse software rendering: 1.29M triangles on a CPU would break scrolling.
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !still, preserveDrawingBuffer: still });
  if (!gl) return false;

  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  let ratio = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(ratio);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.28;
  pmrem.dispose();
  const key = new DirectionalLight(0xffe8d2, 1.9); key.position.set(-2.4, 1.8, 2.6);
  const rim = new DirectionalLight(0xffb37a, 2.2); rim.position.set(2.6, 1.6, -2.2);
  scene.add(key, rim);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.loadAsync(new URL('./yazid-head-hair-v3.glb', import.meta.url).href);
  const size = new Vector3(), mid = new Vector3();
  const bounds = new Box3().setFromObject(model);
  bounds.getSize(size); bounds.getCenter(mid);
  model.position.sub(mid);
  const turn = new Group(); turn.add(model); scene.add(turn);

  const camera = new PerspectiveCamera(24, 10 / 11, 0.01, 100);
  const H = size.y;
  camera.position.set(0, H * 0.03, H * 2.4);
  camera.lookAt(0, H * 0.03, 0);

  let box = boxes[0], w = 0, h = 0;
  const fit = force => {
    if (!force && box.clientWidth === w && box.clientHeight === h) return;
    w = box.clientWidth; h = box.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  fit(true);

  let yaw = yawAt(box), pitch = 0;
  const pose = () => { turn.rotation.set(pitch, yaw, 0); renderer.render(scene, camera); };
  await renderer.compileAsync(scene, camera);
  if (still) return { canvas, set: y => { yaw = y; pose(); } };
  yaw = yawAt(box); pose();

  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '3D model of Yazid’s head. Drag it, or use the left and right arrow keys, to turn it.');

  // Extra rotation from the pointer, a drag or the keyboard, on top of what the scroll asks for.
  let hand = 0, handPitch = 0, drag = null;
  let frame = 0, visible = true, last = 0, slow = 0, dead = false;
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));

  const show = b => {
    if (canvas.parentNode === b) return;
    boxes.forEach(o => { o.classList.toggle('live', o === b); });
    box = b; b.append(canvas); fit(); yaw = clamp(yawAt(b), LIMIT.yaw); pose();
  };
  const wake = () => { if (!frame && visible && !dead) { last = 0; frame = requestAnimationFrame(tick); } };
  const tick = now => {
    frame = 0;
    const dt = last ? now - last : 16;
    if (last) watch(dt);
    if (dead) return;
    last = now;
    const k = 1 - Math.exp(-dt / 110);
    const toYaw = clamp(yawAt(box) + hand, LIMIT.yaw);
    yaw += (toYaw - yaw) * k; pitch += (handPitch - pitch) * k;
    pose();
    if (visible && (Math.abs(toYaw - yaw) > 0.0008 || Math.abs(handPitch - pitch) > 0.0008)) frame = requestAnimationFrame(tick);
  };
  // If frames run long, lower the resolution. If that is not enough, go back to the still image.
  const watch = dt => {
    slow = dt > 24 ? slow + 1 : Math.max(0, slow - 1);
    if (slow < 14) return;
    slow = 0;
    if (ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.7); renderer.setPixelRatio(ratio); fit(true); }
    else retire();
  };
  const retire = () => {
    dead = true;
    boxes.forEach(b => b.classList.remove('live'));
    look.disconnect(); resize.disconnect(); canvas.remove(); renderer.dispose();
    onRetire();
  };

  addEventListener('scroll', wake, { passive: true });
  addEventListener('pointermove', e => {
    if (dead || !visible) return;
    if (drag) {
      hand = drag.hand + (e.clientX - drag.x) / 220;
      handPitch = clamp(drag.pitch + (e.clientY - drag.y) / 420, LIMIT.pitch);
    } else {
      hand = (e.clientX / innerWidth - 0.5) * 0.5;
      handPitch = (e.clientY / innerHeight - 0.5) * 0.14;
    }
    wake();
  }, { passive: true });
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, hand, pitch: handPitch }; canvas.setPointerCapture(e.pointerId); });
  const drop = () => { drag = null; };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('keydown', e => {
    const step = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key];
    if (!step) return;
    e.preventDefault(); hand = clamp(hand + step, LIMIT.yaw); wake();
  });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); retire(); });

  const seen = new Set();
  const look = new IntersectionObserver(list => {
    list.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target));
    visible = seen.size > 0;
    if (visible) { show(boxes.find(b => seen.has(b))); wake(); }
  });
  const resize = new ResizeObserver(() => { if (!dead) { fit(); pose(); } });
  boxes.forEach(b => { look.observe(b); resize.observe(b); });
  return true;
}
