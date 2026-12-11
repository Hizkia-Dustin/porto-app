"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import gsap from "gsap";
import { useLenis } from "lenis/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { contact, whatsappHref } from "../data/contact.mjs";
import { SITE } from "../lib/site.mjs";
import { STATUES } from "../lib/statueList.mjs";
import { BLINDS, FOCUS, LIGHTS, SCREEN_CENTER, handoffCamera, roomTiles, sampleContactRoom } from "../lib/contactRoom.mjs";
import { getTheme, subscribeTheme } from "../lib/theme";
import { playSfx } from "../lib/sound";
import HzArrow from "./HzArrow";
import styles from "./ContactRoom.module.css";

const ROOM = "/assets/contact-room";
// Bump when blender/build_contact_room.py re-exports, so browsers skip the cached GLB.
const ROOM_VERSION = "6";

const HOTSPOTS = {
  hit_phone: { label: "WHATSAPP", hint: "Ada 1 pesan baru" },
  hit_computer: { label: "EMAIL", hint: "Klik untuk copy" },
  hit_envelope: { label: "KIRIM PESAN", hint: "Tulis pesan singkat" },
  hit_poster_instagram: { label: "INSTAGRAM", hint: contact.instagram.handle },
  hit_poster_linkedin: { label: "LINKEDIN", hint: contact.linkedin.handle },
  hit_poster_github: { label: "GITHUB", hint: contact.github.handle },
  hit_lamp: { label: "LAMPU", hint: "On / off" },
  hit_cv: { label: "DOWNLOAD CV", hint: "Klik untuk unduh PDF" },
};
// Wall pieces slide toward the viewer on hover; desk pieces lift up.
const ON_WALL = new Set(["hit_poster_instagram", "hit_poster_github"]);
const HOVER_GLOW = new THREE.Color("#b00024");

// Same textured room, two moods. Dark theme = night room (oxblood walls, lamp + red screen glow).
// Light theme = day room: clay walls and fog that meet the clay page, a bright window, softer lamp.
const ROOM_THEME = {
  dark: {
    clear: "#160000", fog: "#160000", wall: "#2c1416", exposure: 1.05,
    lamp: 6, window: 55, windowColor: LIGHTS.window.color, rim: 1.1,
    ambient: 0.6, sky: "#ffe2d6", ground: "#1e1412", fill: 0.35, fillColor: "#ffc8c0", glow: 0.6,
    line: "#ff2d5a", tiles: 0.32, edges: 0.75,
  },
  light: {
    clear: "#cfc5b8", fog: "#cfc5b8", wall: "#b3a393", exposure: 1.12,
    lamp: 3.5, window: 95, windowColor: "#fff0dc", rim: 0.9,
    ambient: 1.5, sky: "#fff6ee", ground: "#8f8274", fill: 0.9, fillColor: "#fff1e6", glow: 0.15,
    line: "#9c1128", tiles: 0.3, edges: 0.7,
  },
};

const CREDITS = [
  ["Stylized Workplace", "SantyFrow", "https://sketchfab.com/3d-models/stylized-workplace-0860a86d4d644b2184e301bab28b5267"],
  ["Retro computer", "Urpo", "https://sketchfab.com/3d-models/retro-computer-f844c0357d284fd8baa1435e9ff31bb2"],
  ["Redmi Note 11", "fawnswing", "https://sketchfab.com/3d-models/handphone-xiaomi-redmi-note-11-3d-model-c5ff287b263149b9a5a624664a811980"],
].map(([title, author, href]) => [title, author, href, "CC BY 4.0"]).concat(
  // Museum statues (decimated and re-coloured for the About room).
  STATUES.map(({ title, author, href, license }) => [title, author, href, license]),
);

function cssFont(variable, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value ? `${value}, ${fallback}` : fallback;
}

function drawMonitor(ctx, w, h, workOpacity) {
  const css = getComputedStyle(document.documentElement);
  const bg = css.getPropertyValue("--galaxy-bg").trim() || "#160000";
  const ink = css.getPropertyValue("--work-ink").trim() || "#f40c3f";
  const depth = css.getPropertyValue("--work-depth").trim() || "#540000";
  // Rounded CRT glass: corners stay transparent (alphaTest) so the bezel shows through.
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(w * 0.01, h * 0.01, w * 0.98, h * 0.98, w * 0.13); // matches the glass corners
  ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // A sprinkle of fixed "stars" so the screen reads like the Work galaxy behind the letters.
  ctx.fillStyle = ink;
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.15 + ((i * 0.37) % 1) * 0.35;
    ctx.fillRect(((i * 0.618034) % 1) * w, ((i * 0.754878) % 1) * h, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Phase 1: the last frame of the Work section, so leaving Work reads as pulling back out of this screen.
  // Sized against the close-up crop (middle ~68% of the canvas height) to match Work's final frame.
  const size = h * 0.68 * 0.3164;
  ctx.save();
  ctx.globalAlpha = workOpacity;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${size}px WorkDisplay, Impact, sans-serif`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${size * 0.08}px`;
  ctx.fillStyle = depth;
  // Measured against Work's final frame; letterSpacing also pads the last glyph.
  const cx = w * 0.4855 + size * 0.04; // plane centre sits 4 mm right of the camera target
  const cy = h * 0.50375;
  ctx.fillText("WORK", cx + size * 0.018, cy + size * 0.03);
  ctx.fillStyle = ink;
  ctx.fillText("WORK", cx, cy);
  ctx.restore();
  // Phase 2: a terminal prompt that invites the email click.
  ctx.save();
  ctx.globalAlpha = 1 - workOpacity;
  ctx.fillStyle = `rgba(${css.getPropertyValue("--accent-rgb").trim() || "255, 45, 90"}, 0.06)`;
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
  ctx.fillStyle = ink;
  ctx.font = `400 ${h * 0.075}px ${cssFont("--font-mono", "monospace")}`;
  ctx.fillText("> LET'S TALK", w * 0.08, h * 0.42);
  ctx.fillText("> CLICK TO COPY EMAIL_", w * 0.08, h * 0.56);
  ctx.restore();
  // Glass vignette, strongest at the curved edges.
  const glass = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62);
  glass.addColorStop(0, "rgba(0, 0, 0, 0)");
  glass.addColorStop(1, `rgba(0, 0, 0, ${document.documentElement.dataset.theme === "light" ? 0.12 : 0.55})`);
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawPhone(ctx, w, h, pulse) {
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, w, h);
  if (pulse <= 0) return;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = "#edddd4";
  ctx.font = `500 ${w * 0.16}px ${cssFont("--font-mono", "monospace")}`;
  ctx.fillText("09:41", w * 0.27, h * 0.2);
  ctx.fillStyle = "rgba(237, 221, 212, 0.92)";
  ctx.beginPath();
  ctx.roundRect(w * 0.07, h * 0.36, w * 0.86, h * 0.16, w * 0.08);
  ctx.fill();
  ctx.fillStyle = "#25d366";
  ctx.beginPath();
  ctx.arc(w * 0.2, h * 0.44, w * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#15100e";
  ctx.font = `500 ${w * 0.085}px ${cssFont("--font-mono", "monospace")}`;
  ctx.fillText("WhatsApp", w * 0.32, h * 0.425);
  ctx.font = `400 ${w * 0.072}px ${cssFont("--font-mono", "monospace")}`;
  ctx.fillText("1 pesan baru", w * 0.32, h * 0.475);
  ctx.globalAlpha = 1;
}

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/_";

// Letters wrapped for the staggered rise animation (each gets its --i delay index).
function charSpans(text) {
  return [...text].map((c, i) => `<span class="${styles.char}" style="--i:${i}">${c === " " ? "&nbsp;" : c}</span>`).join("");
}

// Settle text from random glyphs into place, left to right.
function scramble(el, text, duration = 420) {
  cancelAnimationFrame(el._scramble || 0);
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const settled = Math.floor(t * text.length);
    el.textContent = [...text].map((c, i) => (i < settled || c === " " ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join("");
    if (t < 1) el._scramble = requestAnimationFrame(tick);
  };
  el._scramble = requestAnimationFrame(tick);
}

function hotspotOf(object) {
  for (let o = object; o; o = o.parent) if (HOTSPOTS[o.name]) return o;
  return null;
}

export default function ContactRoom() {
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const bubbleRef = useRef(null);
  const titleRef = useRef(null);
  const bubbleInnerRef = useRef(null);
  const bubbleTitleRef = useRef(null);
  const bubbleHintRef = useRef(null);
  const bubbleIndexRef = useRef(null);
  const focusRef = useRef(null);
  const lampRef = useRef(true);
  const actionRef = useRef(() => {});
  const toastTimer = useRef(0);
  const panelRef = useRef(null);
  const [panel, setPanel] = useState(null);
  const [toast, setToast] = useState("");
  const [status, setStatus] = useState("loading");
  const [form, setForm] = useState({ name: "", message: "" });
  const [formError, setFormError] = useState("");
  const lenis = useLenis();

  // While a 3D object's panel is open the page must not scroll away under it.
  useEffect(() => {
    if (!panel) return;
    if (lenis) {
      lenis.stop();
      return () => lenis.start();
    }
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = previous; };
  }, [panel, lenis]);

  function flash(text) {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  }

  function open(name) {
    focusRef.current = FOCUS[name] ? name : null;
    setPanel(name);
  }

  function close() {
    focusRef.current = null;
    setPanel(null);
  }

  // The pen on the desk signs the CV: clicking it downloads the PDF.
  function downloadCv() {
    const link = document.createElement("a");
    link.href = SITE.cv;
    link.download = "";
    document.body.append(link);
    link.click();
    link.remove();
  }

  async function copyEmail() {
    if (!contact.email) return flash("Email belum diisi");
    try {
      await navigator.clipboard.writeText(contact.email);
      flash(`Copied: ${contact.email}`);
    } catch {
      window.location.assign(`mailto:${contact.email}`);
    }
  }

  function run(name) {
    if (name === "hit_phone") { playSfx("phone-buzz"); return open("hit_phone"); }
    if (name === "hit_envelope") { playSfx("envelope-open"); return open("hit_envelope"); }
    if (name === "hit_computer") { playSfx("crt-beep"); return copyEmail(); }
    if (name === "hit_cv") { playSfx("ui-hover"); return downloadCv(); }
    if (name === "hit_lamp") {
      playSfx("lamp-switch");
      lampRef.current = !lampRef.current;
      flash(lampRef.current ? "Lampu on" : "Lampu off");
      return;
    }
    const social = { hit_poster_instagram: contact.instagram, hit_poster_linkedin: contact.linkedin, hit_poster_github: contact.github }[name];
    if (social) {
      playSfx("ui-click");
      window.open(social.href, "_blank", "noopener,noreferrer");
    }
  }
  useEffect(() => { actionRef.current = run; });

  function submitForm(event) {
    event.preventDefault();
    if (!form.name.trim() || !form.message.trim()) {
      setFormError("Isi nama dan pesan dulu.");
      return;
    }
    if (!contact.email) {
      setFormError("Email tujuan belum diisi.");
      return;
    }
    const subject = encodeURIComponent(`Portfolio — ${form.name.trim()}`);
    const body = encodeURIComponent(form.message.trim());
    window.location.assign(`mailto:${contact.email}?subject=${subject}&body=${body}`);
  }

  // Move focus into the opened panel. Otherwise it stays on the tapped channel button, and the
  // keyboard (:focus-within) version of the channel list pops up over the panel.
  useEffect(() => {
    if (panel) panelRef.current?.focus({ preventScroll: true });
  }, [panel]);

  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const root = rootRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    } catch {
      root.dataset.webgl = "unavailable"; // lets the page loader stop waiting for this section
      queueMicrotask(() => setStatus("fallback"));
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap; // honours shadow.radius for soft stripe edges

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog("#160000", 4.5, 9);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 40);
    const look = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(9, 9);
    const disposables = [];
    const hotspots = [];
    const proxies = [];
    const bases = new Map();
    const view = { focus: 0, pos: new THREE.Vector3().fromArray(SCREEN_CENTER), look: new THREE.Vector3().fromArray(SCREEN_CENTER), light: 0.08, lamp: 1 };
    let phone = null;
    let hovered = null;
    let progress = 0;
    let visible = false;
    let frame = 0;
    let last = 0;
    let disposed = false;
    let unbindTheme = () => {};
    let handoff = 0;

    // ---- lights (mirrors the Blender scene)
    const spot = (cfg, intensity, mapSize) => {
      const light = new THREE.SpotLight(cfg.color, intensity, 0, cfg.angle, cfg.penumbra, 2);
      light.position.fromArray(cfg.pos);
      light.target.position.fromArray(cfg.target);
      light.castShadow = true;
      light.shadow.mapSize.set(mapSize, mapSize);
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.02;
      light.shadow.camera.near = 0.1;
      scene.add(light, light.target);
      return light;
    };
    const lampLight = spot(LIGHTS.lamp, 6, 1024);
    lampLight.shadow.radius = 5;
    const windowLight = spot(LIGHTS.window, 55, 2048);
    windowLight.shadow.camera.far = 12;
    windowLight.shadow.radius = 8;
    const rim = new THREE.DirectionalLight(LIGHTS.rim.color, 1.1);
    rim.position.fromArray(LIGHTS.rim.pos);
    rim.target.position.fromArray(LIGHTS.rim.target);
    scene.add(rim, rim.target);
    const ambient = new THREE.HemisphereLight("#ffe2d6", "#1e1412", 0.6);
    scene.add(ambient);
    const screenGlow = new THREE.PointLight("#ff2a55", 0.6, 1.6, 2);
    screenGlow.position.set(SCREEN_CENTER[0], SCREEN_CENTER[1], SCREEN_CENTER[2] + 0.25);
    scene.add(screenGlow);
    // Shadowless fill from the viewer so the drawers and corners do not crush to black.
    const fill = new THREE.DirectionalLight("#ffc8c0", 0.35);
    fill.position.set(0.6, 2.2, 4);
    scene.add(fill);
    const base = { lamp: lampLight.intensity, window: windowLight.intensity, rim: rim.intensity, ambient: ambient.intensity, tiles: 0.32, edges: 0.75 };

    // Invisible window blinds: they write no colour but still cast the striped shadow.
    const blindGeo = new THREE.BoxGeometry(0.05, 0.04, 1.6);
    const blindMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    disposables.push(blindGeo, blindMat);
    for (const p of BLINDS) {
      const blind = new THREE.Mesh(blindGeo, blindMat);
      blind.position.fromArray(p);
      blind.rotation.z = THREE.MathUtils.degToRad(30);
      blind.castShadow = true;
      scene.add(blind);
    }

    // Tile grid from the Work tunnel, fitted to this room's walls and floor, plus heavier corner edges.
    // Unlit lines, so they fade in with the room lights instead of glowing in the dark close-up.
    const { tiles, edges } = roomTiles();
    const lineSet = (points) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      const mat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
      disposables.push(geo, mat);
      scene.add(new THREE.LineSegments(geo, mat));
      return mat;
    };
    const tileMat = lineSet(tiles);
    const edgeMat = lineSet(edges);

    // ---- canvas screens
    const makeScreen = (w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false; // glTF UVs are top-down.
      disposables.push(tex);
      return { c, ctx: c.getContext("2d"), tex };
    };
    const monitor = makeScreen(1024, 862); // 0.38 x 0.32 m screen plane
    const phoneScreen = makeScreen(256, 572);
    let lastScreenText = -1;
    let lastPulse = -1;
    let roomRoot = null;

    function applyTheme() {
      const t = ROOM_THEME[getTheme()];
      renderer.setClearColor(t.clear, 1);
      renderer.toneMappingExposure = t.exposure;
      scene.fog.color.set(t.fog);
      base.lamp = t.lamp;
      base.window = t.window;
      base.rim = t.rim;
      base.ambient = t.ambient;
      windowLight.color.set(t.windowColor);
      ambient.color.set(t.sky);
      ambient.groundColor.set(t.ground);
      fill.color.set(t.fillColor);
      fill.intensity = t.fill;
      screenGlow.intensity = t.glow;
      tileMat.color.set(t.line);
      edgeMat.color.set(t.line);
      base.tiles = t.tiles;
      base.edges = t.edges;
      // Hover copies keep the material name, so they repaint too.
      roomRoot?.traverse((o) => {
        if (!o.isMesh) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.name === "base") m.color.set(t.wall); });
      });
      lastScreenText = -1; // redraw the monitor in the new palette
      wake();
    }
    applyTheme();

    new GLTFLoader().load(`${ROOM}/room.glb?v=${ROOM_VERSION}`, (gltf) => {
      if (disposed) return;
      const room = gltf.scene;
      // The pen on the desk is the CV hotspot.
      // (GLTFLoader strips the dot from "Cylinder.011" when it sanitises node names.)
      const pen = room.getObjectByName("Cylinder011");
      if (pen) pen.name = "hit_cv";
      // Its cream cap is a sibling node; parent it to the pen so it lifts with it on hover.
      const penCap = room.getObjectByName("Cylinder012");
      if (pen && penCap) { room.updateMatrixWorld(true); pen.attach(penCap); }
      const screenMat = new THREE.MeshBasicMaterial({ map: monitor.tex, toneMapped: false, alphaTest: 0.5 });
      const phoneMat = new THREE.MeshBasicMaterial({ map: phoneScreen.tex, toneMapped: false });
      disposables.push(screenMat, phoneMat);
      room.traverse((o) => {
        if (o.isMesh) {
          disposables.push(o.geometry);
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            // The Sketchfab computer ships with alphaMode BLEND on its whole body, which renders it hollow.
            m.transparent = false;
            m.depthWrite = true;
            m.opacity = 1;
            disposables.push(m);
            if (m.map) disposables.push(m.map);
          });
          if (o.name === "screen_monitor") { o.material = screenMat; return; }
          if (o.name === "screen_phone") { o.material = phoneMat; return; }
          o.castShadow = true;
          o.receiveShadow = true;
        }
        if (HOTSPOTS[o.name]) {
          hotspots.push(o);
          bases.set(o, { pos: o.position.clone(), rot: o.rotation.clone(), lift: 0, push: new THREE.Vector3() });
        }
      });
      scene.add(room);
      room.updateMatrixWorld(true);
      // The screen plane is exported at the scene root; parent it so it lifts with the computer.
      const computer = room.getObjectByName("hit_computer");
      const screenPlane = room.getObjectByName("screen_monitor");
      if (computer && screenPlane) computer.attach(screenPlane);


      // Static hit boxes: hover moves the real object, which would make it slip out from under the cursor.
      const proxyMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
      disposables.push(proxyMat);
      const towardCamera = new THREE.Vector3(0.55, 2.15, 3.1);
      for (const group of hotspots) {
        const box = new THREE.Box3().setFromObject(group).expandByScalar(0.02);
        if (!ON_WALL.has(group.name)) box.max.y += 0.06;
        const size = box.getSize(new THREE.Vector3());
        const proxy = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), proxyMat);
        box.getCenter(proxy.position);
        // Where the callout dot sits: the top of desk items, the middle of wall pieces.
        const anchor = proxy.position.clone();
        if (!ON_WALL.has(group.name)) anchor.y = box.max.y - 0.06;
        bases.get(group).anchor = anchor;
        proxy.userData.target = group;
        proxies.push(proxy);
        scene.add(proxy);
        disposables.push(proxy.geometry);
        // Hover offset in the group's parent space.
        const worldPush = ON_WALL.has(group.name)
          ? towardCamera.clone().sub(proxy.position).normalize().multiplyScalar(0.012)
          : new THREE.Vector3(0, group.name === "hit_phone" ? 0.07 : 0.035, 0);
        const parentInv = group.parent.matrixWorld.clone().invert();
        const a = new THREE.Vector3().applyMatrix4(parentInv);
        const b = worldPush.applyMatrix4(parentInv);
        bases.get(group).push.copy(b.sub(a));
        // Own material copies so the hover glow does not light up every object sharing a material.
        const glow = [];
        group.traverse((o) => {
          if (!o.isMesh || o.name.startsWith("screen_")) return;
          const own = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => {
            const copy = m.clone();
            disposables.push(copy);
            if (copy.emissive) glow.push({ m: copy, base: copy.emissive.clone() });
            return copy;
          });
          o.material = Array.isArray(o.material) ? own : own[0];
        });
        bases.get(group).glow = glow;
      }
      phone = room.getObjectByName("hit_phone");

      // Walls are painted per theme (calmer than the Blender bake in both): see ROOM_THEME.
      roomRoot = room;
      unbindTheme = subscribeTheme(applyTheme);
      applyTheme();
      // Compile shaders behind the page loader so the room does not stall when it is first revealed.
      renderer.compile(scene, camera);
      root.dataset.webgl = "ready";
      setStatus("ready");
      wake();
    }, undefined, () => {
      if (disposed) return;
      root.dataset.webgl = "unavailable";
      setStatus("fallback");
    });

    const trigger = ScrollTrigger.create({
      trigger: root,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => { progress = self.progress; wake(); },
      onRefresh: (self) => { progress = self.progress; wake(); },
    });

    // Contact overlaps the last viewport of Work (see .contact margin). While it slides in, pin the stage
    // to the viewport and keep it invisible, then cross-fade onto the identical "WORK" screen frame.
    const approach = ScrollTrigger.create({
      trigger: root,
      start: "top bottom",
      end: "top top",
      onUpdate: (self) => applyApproach(self.progress),
      onRefresh: (self) => applyApproach(self.progress),
      onLeave: () => applyApproach(1),
      onLeaveBack: () => applyApproach(0),
    });
    function applyApproach(a) {
      // Pin with CSS (position: fixed) rather than a per-frame translate: a translate read from the
      // section's rect went stale on fast scrolls and left the stage parked off-screen (a blank room).
      if (a > 0 && a < 1) stage.dataset.approach = "true";
      else delete stage.dataset.approach;
      // Only hide while Work is actually mounted and pinned underneath; otherwise (refresh, deep link,
      // Work not loaded yet) a transparent stage would leave a bare red page.
      const work = document.getElementById("work");
      const workPinned = !!work && work.getBoundingClientRect().bottom >= window.innerHeight - 2;
      const opacity = motion.matches || !workPinned ? 1 : THREE.MathUtils.clamp((a - 0.55) / 0.45, 0, 1);
      handoff = opacity;
      // Work shrinks by the same amount the camera pulls back, so the cross-fade has no double image.
      document.documentElement.style.setProperty("--work-handoff", String(opacity));
      stage.style.opacity = String(opacity);
      stage.style.pointerEvents = opacity < 1 ? "none" : "";
      if (opacity > 0) wake();
    }

    function pick() {
      if (!proxies.length) return null;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(proxies, false)[0];
      return hit ? hotspotOf(hit.object.userData.target) : null;
    }

    function setHovered(next) {
      if (next === hovered) return;
      hovered = next;
      if (hovered) {
        playSfx(hovered.name === "hit_phone" ? "phone-buzz" : "ui-hover");
      }
      stage.style.cursor = hovered ? "pointer" : "";
    }

    // Callout pinned to the hovered 3D object: the element's origin is the dot on the object.
    const bubbleAnchor = new THREE.Vector3();
    let bubbleKey = null;
    function updateBubble(target) {
      const el = bubbleRef.current;
      if (!el) return;
      if (!target || !bases.get(target)?.anchor) {
        if (bubbleKey !== null) { el.dataset.show = "false"; bubbleKey = null; }
        return;
      }
      const key = target.name;
      if (key !== bubbleKey) {
        bubbleKey = key;
        bubbleTitleRef.current.innerHTML = charSpans(HOTSPOTS[key].label);
        const index = String(Object.keys(HOTSPOTS).indexOf(key) + 1).padStart(2, "0");
        if (motion.matches) {
          bubbleIndexRef.current.textContent = index;
          bubbleHintRef.current.textContent = HOTSPOTS[key].hint.toUpperCase();
        } else {
          scramble(bubbleIndexRef.current, index, 260);
          scramble(bubbleHintRef.current, HOTSPOTS[key].hint.toUpperCase(), 520);
        }
        el.dataset.show = "true";
        const inner = bubbleInnerRef.current;
        inner.classList.remove(styles.pop);
        void inner.offsetWidth; // restart the pop animation
        inner.classList.add(styles.pop);
      }
      bubbleAnchor.copy(bases.get(target).anchor).project(camera);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const x = (bubbleAnchor.x + 1) / 2 * w;
      const y = (1 - bubbleAnchor.y) / 2 * h;
      // Lead the label away from the nearest edge so it never leaves the viewport,
      // and drop it below the object when the raised label would run into the corner title.
      const lead = w < 640 ? 36 : 64;
      const side = w < 640 ? (x > w * 0.5 ? "left" : "right") : (x > w - 320 ? "left" : "right");
      const labelLeft = side === "right" ? x + lead : x - lead - 280;
      const raised = { left: labelLeft, right: labelLeft + 280, top: y - lead - 100, bottom: y - lead };
      const title = titleRef.current;
      let hitsTitle = false;
      if (title && Number(title.style.opacity) > 0.1) {
        const s = stage.getBoundingClientRect();
        const t = title.getBoundingClientRect();
        hitsTitle = raised.left < t.right - s.left + 24 && raised.right > t.left - s.left - 24
          && raised.top < t.bottom - s.top + 24 && raised.bottom > t.top - s.top - 24;
      }
      el.dataset.side = side;
      el.dataset.drop = y < 200 || hitsTitle ? "down" : "up";
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }

    function draw(time) {
      frame = 0;
      if (disposed || !visible || document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (time - last) / 1000 || 0.016));
      last = time;
      const state = sampleContactRoom(progress, motion.matches);
      const focusName = focusRef.current;
      const focus = focusName ? FOCUS[focusName] : null;
      view.focus = THREE.MathUtils.damp(view.focus, focus ? 1 : 0, motion.matches ? 60 : 5, dt);
      if (focus) { view.pos.fromArray(focus.pos); view.look.fromArray(focus.look); }
      const aspect = camera.aspect;
      const portraitFactor = aspect < 0.85 ? THREE.MathUtils.clamp((0.85 - aspect) / 0.4, 0, 1) : 0;
      if (handoff < 1 && progress <= 0) {
        // Still sliding over Work: track the shrinking Work frame so the two images stay aligned.
        const hand = handoffCamera(handoff);
        camera.position.fromArray(hand.pos);
        look.fromArray(hand.look);
      } else {
        camera.position.fromArray(state.pos).lerp(view.pos, view.focus);
        look.fromArray(state.look).lerp(view.look, view.focus);
        if (portraitFactor > 0 && state.zoom > 0) {
          camera.position.z += 1.35 * portraitFactor * state.zoom * (1 - view.focus);
        }
      }
      if (aspect < 1 && state.zoom > 0) {
        const safeAspect = Math.max(aspect, 0.42);
        const wideFov = Math.min(72, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(state.fov / 2)) * (1.05 / safeAspect))));
        camera.fov = THREE.MathUtils.lerp(state.fov, wideFov, state.zoom * (1 - view.focus * 0.45));
      } else {
        camera.fov = state.fov;
      }
      // Portrait: the widened view leaves an empty band above the room. Shift the frame so the room
      // sits right under the corner title and the floor below takes the channel list.
      const lift = portraitFactor * state.zoom * (1 - view.focus) * 0.16;
      if (lift > 0.001) {
        const vw = canvas.clientWidth;
        const vh = canvas.clientHeight;
        camera.setViewOffset(vw, vh, 0, vh * lift, vw, vh);
      } else if (camera.view?.enabled) {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
      camera.lookAt(look);

      view.light = THREE.MathUtils.damp(view.light, state.light, 6, dt);
      view.lamp = THREE.MathUtils.damp(view.lamp, lampRef.current ? 1 : 0, 8, dt);
      lampLight.intensity = base.lamp * view.light * view.lamp;
      windowLight.intensity = base.window * view.light * (0.55 + 0.45 * view.lamp);
      rim.intensity = base.rim * view.light;
      ambient.intensity = base.ambient * (0.35 + 0.65 * view.light) * (0.6 + 0.4 * view.lamp);
      tileMat.opacity = base.tiles * view.light;
      edgeMat.opacity = base.edges * view.light;

      const textOpacity = Math.round(state.screenTextOpacity * 40) / 40;
      if (textOpacity !== lastScreenText) {
        drawMonitor(monitor.ctx, monitor.c.width, monitor.c.height, textOpacity);
        monitor.tex.needsUpdate = true;
        lastScreenText = textOpacity;
      }

      // Phone buzz: every 4s while the room is interactive and nobody is hovering it.
      const buzzing = state.interactive && !focusName && hovered !== phone && (time / 1000) % 4 < 0.6;
      const pulse = !state.interactive ? 0 : focusName === "hit_phone" || hovered === phone || buzzing ? 1 : 0.18;
      if (pulse !== lastPulse) {
        drawPhone(phoneScreen.ctx, phoneScreen.c.width, phoneScreen.c.height, pulse);
        phoneScreen.tex.needsUpdate = true;
        lastPulse = pulse;
      }

      setHovered(state.interactive && !focusName && pointer.x < 2 ? pick() : null);
      updateBubble(state.interactive && !focusName ? hovered : null);
      stage.dataset.interactive = state.interactive && !focusName ? "true" : "false";
      if (titleRef.current) {
        titleRef.current.style.opacity = String(focusName ? 0 : Math.min(1, state.titleOpacity * 3));
        // Letters rise in once the room is revealed, and sink again when scrolling back to the screen.
        const shown = titleRef.current.dataset.in === "true";
        if (!shown && state.titleOpacity > 0.4) titleRef.current.dataset.in = "true";
        else if (shown && state.titleOpacity < 0.05) titleRef.current.dataset.in = "false";
      }

      let animating = view.focus > 0.001 && view.focus < 0.999;
      for (const group of hotspots) {
        const b = bases.get(group);
        const goal = group === hovered || focusName === group.name ? 1 : 0;
        b.lift = THREE.MathUtils.damp(b.lift, goal, 10, dt);
        if (Math.abs(b.lift - goal) > 0.002) animating = true;
        group.position.copy(b.pos).addScaledVector(b.push, b.lift);
        for (const g of b.glow) g.m.emissive.copy(g.base).lerp(HOVER_GLOW, b.lift * 0.09);
        group.rotation.copy(b.rot);
        if (group === phone) {
          group.rotation.x += b.lift * 0.35;
          if (buzzing && b.lift < 0.05) {
            group.rotation.z += Math.sin(time / 18) * 0.03;
            animating = true;
          }
        }
      }


      renderer.render(scene, camera);
      if (state.interactive || animating || Math.abs(view.light - state.light) > 0.002) wake();
    }

    function wake() {
      if (!frame && visible && !document.hidden && !disposed) frame = requestAnimationFrame(draw);
    }

    const onMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      wake();
    };
    const onLeave = () => { pointer.set(9, 9); wake(); };
    const onClick = (event) => {
      onMove(event);
      if (focusRef.current || !sampleContactRoom(progress, motion.matches).interactive) return;
      const hit = pick();
      if (hit) actionRef.current(hit.name);
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("click", onClick);

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      trigger.refresh();
      wake();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
    io.observe(stage);
    document.addEventListener("visibilitychange", wake);
    motion.addEventListener("change", wake);
    document.fonts?.ready.then(() => { lastScreenText = -1; lastPulse = -1; wake(); });
    resize();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      unbindTheme();
      trigger.kill();
      approach.kill();
      document.documentElement.style.removeProperty("--work-handoff");
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
      document.removeEventListener("visibilitychange", wake);
      motion.removeEventListener("change", wake);
      new Set(disposables).forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  const wa = whatsappHref();
  const channels = [
    ["hit_phone", "WHATSAPP"],
    ["hit_computer", "EMAIL"],
    ["hit_envelope", "PESAN"],
    ["hit_poster_instagram", "INSTAGRAM"],
    ["hit_poster_linkedin", "LINKEDIN"],
    ["hit_poster_github", "GITHUB"],
    ["hit_cv", "CV"],
  ];

  return (
    <section id="contact" className={styles.contact} ref={rootRef} aria-labelledby="contact-title" data-status={status}>
      <div className={styles.stage} ref={stageRef} data-panel={panel ? "open" : "closed"}>
        <canvas className={styles.canvas} ref={canvasRef} aria-hidden="true" />
        {/* Section marker, pure typography in the top-left corner. */}
        <h2 id="contact-title" className={styles.title} ref={titleRef} data-in="false" aria-label="Contact me">
          <small aria-hidden="true">04 — CONTACT</small>
          <span className={styles.titleLine} aria-hidden="true">
            <span>{[..."CONTACT"].map((c, i) => <span key={i} className={styles.char} style={{ "--i": i }}>{c}</span>)}</span>
            <em>{[..."ME."].map((c, i) => <span key={i} className={styles.char} style={{ "--i": i + 8 }}>{c}</span>)}</em>
          </span>
        </h2>
        {/* Exhibit-style callout: a dot on the object, a leader line and a typographic label. */}
        <div className={styles.callout} ref={bubbleRef} data-show="false" aria-hidden="true">
          <i className={styles.calloutDot} />
          <div className={styles.calloutBody} ref={bubbleInnerRef}>
            <i className={styles.calloutLine} />
            <div className={styles.calloutLabel}>
              <small ref={bubbleIndexRef} />
              <strong ref={bubbleTitleRef} />
              <span ref={bubbleHintRef} />
            </div>
          </div>
        </div>

        {/* Keyboard / screen-reader access only; the room itself is the visible UI. */}
        <nav className={styles.srNav} aria-label="Contact channels">
          {channels.map(([name, label], i) => (
            <button key={name} type="button" className="cursor-target" data-cursor-label={label} data-index={String(i + 1).padStart(2, "0")} onClick={() => run(name)}>
              {label}
            </button>
          ))}
          <p>
            3D:{" "}
            {CREDITS.map(([title, author, href, license]) => (
              <a key={href} href={href} target="_blank" rel="noopener noreferrer">{title} by {author} ({license})</a>
            ))}
          </p>
        </nav>

        {panel === "hit_phone" && (
          <div className={styles.panel} ref={panelRef} tabIndex={-1} data-lenis-prevent role="dialog" aria-modal="false" aria-labelledby="wa-title">
            <div className={styles.phoneUi}>
              <header>
                <span className={styles.avatar}>HZ</span>
                <div><strong id="wa-title">Hizkia Dustin</strong><small>online · biasanya balas cepat</small></div>
              </header>
              <div className={styles.chat}>
                <p className={styles.bubbleIn}>Halo! Makasih udah mampir ke portfolio aku.</p>
                <p className={styles.bubbleIn}>Mau ngobrol soal project UI/UX atau frontend?</p>
                <p className={styles.bubbleOut}>{contact.whatsappGreeting}</p>
              </div>
              {wa ? (
                <a className={`${styles.primary} cursor-target`} href={wa} target="_blank" rel="noopener noreferrer" data-cursor-label="CHAT">CHAT DI WHATSAPP <HzArrow direction="out" size={12} /></a>
              ) : (
                <p className={styles.missing}>Nomor WhatsApp belum diisi.</p>
              )}
              <button type="button" className={`${styles.back} cursor-target`} onClick={close}><HzArrow direction="left" size={12} /> KEMBALI<span className={styles.escHint}>&nbsp;(ESC)</span></button>
            </div>
          </div>
        )}

        {panel === "hit_envelope" && (
          <div className={styles.panel} ref={panelRef} tabIndex={-1} data-lenis-prevent role="dialog" aria-modal="false" aria-labelledby="mail-title">
            <form className={styles.letter} onSubmit={submitForm} noValidate>
              <span className={styles.stamp}>HZ</span>
              <h3 id="mail-title">Kirim pesan.</h3>
              <label>
                NAMA
                <input value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setFormError(""); }} autoComplete="name" placeholder="cth. Rani, Studio Lumen" />
              </label>
              <label>
                PESAN
                <textarea rows={4} placeholder="Halo Hizkia, saya mau ngobrol soal project website untuk…" value={form.message} onChange={(e) => { setForm({ ...form, message: e.target.value }); setFormError(""); }} />
              </label>
              {formError && <p className={styles.error} role="alert">{formError}</p>}
              <div className={styles.actions}>
                <button type="button" className={`${styles.back} cursor-target`} onClick={close}><HzArrow direction="left" size={12} /> KEMBALI</button>
                <button type="submit" className={`${styles.primary} cursor-target`}>KIRIM <HzArrow direction="out" size={12} /></button>
              </div>
            </form>
          </div>
        )}

        <p className={styles.toast} data-show={toast ? "true" : "false"} role="status">{toast}</p>
      </div>
    </section>
  );
}
