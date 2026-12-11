import * as THREE from "three";
import { createTunnelCards } from "./tunnelCards";
import { bindSceneTheme } from "./sceneTheme";
import { playSfx } from "./sound";

// The page loader's corridor: the Work tunnel itself (walls, red grid, dust) with its flying project
// cards, which can be grabbed and thrown exactly as in Work. state.cameraZ drives the walk-in on START.
export function startLoaderTunnel(canvas, root, state) {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor("#101413", 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120);
  const disposables = [];

  function surface(color) {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    disposables.push(material);
    return material;
  }

  function quad(points, material) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    disposables.push(geometry);
    scene.add(new THREE.Mesh(geometry, material));
  }

  // Same tunnel as WorkSection: dark walls carrying the red as grid lines, far end open.
  const red = surface("#1c0b0e");
  const shade = surface("#160809");
  quad([[-12, 7.25, 9], [12, 7.25, 9], [12, 7.25, -46], [-12, 7.25, -46]], shade);
  quad([[-12, -7.25, 9], [12, -7.25, 9], [12, -7.25, -46], [-12, -7.25, -46]], red);
  quad([[-12, -7.25, 9], [-12, 7.25, 9], [-12, 7.25, -46], [-12, -7.25, -46]], red);
  quad([[12, -7.25, 9], [12, 7.25, 9], [12, 7.25, -46], [12, -7.25, -46]], red);

  const lines = [];
  const line = (a, b) => lines.push(...a, ...b);
  for (let z = 8; z >= -46; z -= 1.2) {
    line([-12, -7.24, z], [12, -7.24, z]);
    line([-12, 7.24, z], [12, 7.24, z]);
    line([-11.99, -7.25, z], [-11.99, 7.25, z]);
    line([11.99, -7.25, z], [11.99, 7.25, z]);
  }
  for (let x = -12; x <= 12; x += 0.6) {
    line([x, -7.24, 9], [x, -7.24, -46]);
    line([x, 7.24, 9], [x, 7.24, -46]);
  }
  for (let y = -7.2; y <= 7.25; y += 0.6) {
    line([-11.99, y, 9], [-11.99, y, -46]);
    line([11.99, y, 9], [11.99, y, -46]);
  }
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  const gridMaterial = new THREE.LineBasicMaterial({ color: "#ff2d5a", transparent: true, opacity: 0.32 });
  disposables.push(gridGeometry, gridMaterial);
  scene.add(new THREE.LineSegments(gridGeometry, gridMaterial));

  const dust = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    dust.set([((i * 0.618034) % 1 - 0.5) * 23, ((i * 0.414214) % 1 - 0.5) * 14, -8 - ((i * 0.754878) % 1) * 37], i * 3);
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  const dustMaterial = new THREE.PointsMaterial({ color: "#ff4c4c", size: 0.04, transparent: true, opacity: 0.55, depthWrite: false });
  disposables.push(dustGeometry, dustMaterial);
  scene.add(new THREE.Points(dustGeometry, dustMaterial));

  const unbindTheme = bindSceneTheme(scene, renderer, { darkBackground: "#101413", alpha: 0, invalidate: () => {} });
  // Project cards with their preview images; added after the theme binding so photos keep their colours.
  const cards = createTunnelCards(scene, () => {});

  const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const toNdc = (event) => {
    const rect = canvas.getBoundingClientRect();
    return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  };
  const onDown = (event) => {
    if (event.button !== 0 || event.target.closest("button")) return;
    if (!cards.pointerDown(toNdc(event), camera)) return;
    event.preventDefault();
    root.setPointerCapture?.(event.pointerId);
    root.style.cursor = "grabbing";
    playSfx("card-grab");
  };
  const onMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.targetX = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    mouse.targetY = THREE.MathUtils.clamp(-(((event.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
    const ndc = toNdc(event);
    if (cards.pointerMove(ndc, camera)) return;
    root.style.cursor = cards.hover(ndc, camera) ? "grab" : "";
  };
  const onUp = (event) => {
    const thrown = cards.pointerUp();
    if (!thrown) return;
    root.releasePointerCapture?.(event.pointerId);
    root.style.cursor = "grab";
    playSfx("card-throw", { rate: 0.9 + Math.min(thrown.speed || 0, 22) / 22 * 0.32 });
  };
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onUp);

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    renderer.setSize(width, height, false);
    const aspect = width / Math.max(1, height);
    camera.aspect = aspect;
    camera.fov = aspect < 1
      ? Math.min(72, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) / Math.max(aspect, 0.42))))
      : 50;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  let frame = 0;
  let last = performance.now();
  const start = last;
  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    mouse.x = THREE.MathUtils.damp(mouse.x, mouse.targetX, 8, dt);
    mouse.y = THREE.MathUtils.damp(mouse.y, mouse.targetY, 8, dt);
    camera.position.set(mouse.x * 0.45, mouse.y * 0.35, state.cameraZ);
    camera.rotation.z = -mouse.x * 0.025;
    cards.update({ time: (now - start) / 1000, cameraZ: state.cameraZ, progress: 0, dt, mouse, reducedMotion: motion.matches });
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onUp);
    unbindTheme();
    cards.dispose();
    disposables.forEach(item => item.dispose());
    renderer.dispose();
  };
}
