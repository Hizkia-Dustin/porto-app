"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLenis } from "lenis/react";
import Galaxy from "./Galaxy";
import WorkLetters from "./WorkLetters";
import WorkProjects from "./WorkProjects";
import ProjectSheet from "./ProjectSheet";
import { projects } from "../data/projects.mjs";
import { projectScrollProgress, projectTrackX, sampleProjectSequence, WORK_INTRO_END } from "../lib/workProjects.mjs";
import { sampleWorkJourney } from "../lib/workJourney.mjs";
import { LETTER_COPIES, sampleWorkLetter } from "../lib/workLetters.mjs";
import styles from "./WorkSection.module.css";
import { bindSceneTheme } from "../lib/sceneTheme";
import { useTheme } from "../lib/theme";
import { createTunnelCards } from "../lib/tunnelCards";
import { playSfx } from "../lib/sound";
import { softwareGpu } from "../lib/gpu.mjs";

const MARQUEE_COPIES = 16;

export default function WorkSection() {
  const light = useTheme() === "light";
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const trackRef = useRef(null);
  const canvasRef = useRef(null);
  const entryRef = useRef(null);
  const lettersRef = useRef(null);
  const projectsRef = useRef(null);
  const stripRef = useRef(null);
  const [activeProject, setActiveProject] = useState(0);
  const [sheetIndex, setSheetIndex] = useState(null);
  const lenis = useLenis();
  const projectsKey = projects.map(p => `${p.id}:${p.image}:${p.imagePosition || ""}`).join("|");

  function selectProject(index) {
    const root = rootRef.current;
    const strip = stripRef.current;
    if (!root || !strip || !stageRef.current || index < 0 || index >= strip.children.length) return;
    const centers = [...strip.children].map(card => card.offsetLeft + card.offsetWidth / 2);
    const progress = projectScrollProgress(centers[index], stageRef.current.clientWidth, centers.at(-1));
    const top = window.scrollY + root.getBoundingClientRect().top + (root.offsetHeight - stageRef.current.clientHeight) * progress;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (lenis) lenis.scrollTo(top, { duration: reducedMotion ? 0 : 1 });
    else window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
  }

  // Exhibit sheet: open on card click, freeze the scroll journey while it is up.
  function openSheet(index) {
    if (stageRef.current) stageRef.current.scrollLeft = 0;
    playSfx("zoom-whoosh");
    selectProject(index);
    setSheetIndex(index);
  }
  function closeSheet() {
    const index = sheetIndex;
    setSheetIndex(null);
    requestAnimationFrame(() => stripRef.current?.children[index]?.focus({ preventScroll: true }));
  }
  function navigateSheet(step) {
    setSheetIndex((current) => (current + step + projects.length) % projects.length);
  }
  useEffect(() => {
    if (sheetIndex === null || !lenis) return;
    lenis.stop();
    return () => lenis.start();
  }, [sheetIndex, lenis]);

  function enterWork(event) {
    event.preventDefault();
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    const top = window.scrollY + root.getBoundingClientRect().top + (root.offsetHeight - stage.offsetHeight) * WORK_INTRO_END * 0.58;
    if (lenis) {
      lenis.scrollTo(top, {
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 2,
      });
    } else {
      window.scrollTo({ top, behavior: "smooth" });
    }
  }

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const root = rootRef.current;
    const stage = stageRef.current;
    const track = trackRef.current;
    const canvas = canvasRef.current;
    const entry = entryRef.current;
    const letters = [...lettersRef.current.children];
    const projectGallery = projectsRef.current;
    const strip = stripRef.current;
    const cards = [...strip.children];
    if (!root || !stage || !track || !canvas || !entry) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let renderer;
    try {
      if (softwareGpu()) throw new Error("software WebGL");
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      root.dataset.webgl = "unavailable";
      projectGallery.inert = false;
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor("#101413", 0);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120);
    const materials = [];

    function surface(color) {
      const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      materials.push(m);
      return m;
    }

    function quad(points, material) {
      const g = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      scene.add(new THREE.Mesh(g, material));
    }

    // Dark walls carry the red as grid lines only (large red fields strained the eyes).
    const red = surface("#1c0b0e");
    const shade = surface("#160809");
    quad([[-12, 7.25, 9], [12, 7.25, 9], [12, 7.25, -46], [-12, 7.25, -46]], shade);
    quad([[-12, -7.25, 9], [12, -7.25, 9], [12, -7.25, -46], [-12, -7.25, -46]], red);
    quad([[-12, -7.25, 9], [-12, 7.25, 9], [-12, 7.25, -46], [-12, -7.25, -46]], red);
    quad([[12, -7.25, 9], [12, 7.25, 9], [12, 7.25, -46], [12, -7.25, -46]], red);
    // Leave the far end open so Galaxy is visible through the tunnel.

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
    materials.push(gridMaterial);
    scene.add(new THREE.LineSegments(gridGeometry, gridMaterial));

    const dust = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      dust.set([
        ((i * 0.618034) % 1 - 0.5) * 23,
        ((i * 0.414214) % 1 - 0.5) * 14,
        -8 - ((i * 0.754878) % 1) * 37,
      ], i * 3);
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute("position", new THREE.BufferAttribute(dust, 3));
    const dustMaterial = new THREE.PointsMaterial({
      color: "#ff4c4c",
      size: 0.04,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    materials.push(dustMaterial);
    const particles = new THREE.Points(dustGeometry, dustMaterial);
    scene.add(particles);

    let viewportWidth = stage.clientWidth;
    let viewportHeight = stage.clientHeight;
    let letterUnit = Math.min(viewportHeight, viewportWidth * 1.05);
    let cardCenters = [...strip.children].map(card => card.offsetLeft + card.offsetWidth / 2);
    let activeCard = -1;
    let progress = 0;
    let visible = false;
    let frame = 0;
    let lastTime = 0;
    let renderedCameraZ = null;
    let tunnelLift = 0;
    let disposed = false;
    const playhead = { progress: 0 };
    const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };

    const handlePointerMove = (event) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      mouse.targetX = THREE.MathUtils.clamp(nx, -1, 1);
      mouse.targetY = THREE.MathUtils.clamp(ny, -1, 1);
      wake();
    };
    stage.addEventListener("pointermove", handlePointerMove);

    // Grab & throw the flying project cards.
    const toNdc = (event) => {
      const rect = canvas.getBoundingClientRect();
      return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    };
    const tunnelLive = () => tunnelLift < 0.5 && Number(canvas.style.opacity || 1) > 0.5;
    const handleGrabDown = (event) => {
      if (event.button !== 0 || !tunnelLive() || event.target.closest("a, button, article, [role='button']")) return;
      if (!tunnelCards.pointerDown(toNdc(event), camera)) return;
      event.preventDefault();
      stage.setPointerCapture?.(event.pointerId);
      stage.style.cursor = "grabbing";
      playSfx("card-grab");
      wake();
    };
    const handleGrabMove = (event) => {
      const ndc = toNdc(event);
      if (tunnelCards.pointerMove(ndc, camera)) { wake(); return; }
      stage.style.cursor = tunnelLive() && tunnelCards.hover(ndc, camera) ? "grab" : "";
    };
    const handleGrabUp = (event) => {
      const thrown = tunnelCards.pointerUp();
      if (!thrown) return;
      stage.releasePointerCapture?.(event.pointerId);
      stage.style.cursor = "grab";
      const rate = 0.9 + Math.min(thrown.speed || 0, 22) / 22 * 0.32;
      playSfx("card-throw", { rate });
      wake();
    };
    stage.addEventListener("pointerdown", handleGrabDown);
    stage.addEventListener("pointermove", handleGrabMove);
    stage.addEventListener("pointerup", handleGrabUp);
    stage.addEventListener("pointercancel", handleGrabUp);

    const trigger = ScrollTrigger.create({
      trigger: root,
      start: "top top",
      end: "bottom bottom",
      onUpdate: self => { progress = self.progress; wake(); },
      onRefresh: self => { progress = self.progress; wake(); },
    });

    function draw(time) {
      frame = 0;
      if (disposed || !visible || document.hidden) return;
      const dt = Math.min(0.05, Math.max(0, (time - lastTime) / 1000 || 0.016));
      lastTime = time;

      playhead.progress = motion.matches || Math.abs(playhead.progress - progress) < 0.00001
        ? progress
        : THREE.MathUtils.damp(playhead.progress, progress, 14, dt);

      const sequence = sampleProjectSequence(playhead.progress);
      const state = sampleWorkJourney(sequence.intro, motion.matches);
      const projectOpacity = THREE.MathUtils.smoothstep(playhead.progress, WORK_INTRO_END - 0.015, WORK_INTRO_END) * (motion.matches ? 1 - sequence.exit : 1);
      projectGallery.style.opacity = String(projectOpacity);
      projectGallery.style.visibility = projectOpacity > 0 ? "visible" : "hidden";
      projectGallery.inert = projectOpacity < 0.95 || sequence.exit > 0.01;
      const stripX = projectTrackX(sequence.gallery, viewportWidth, cardCenters.at(-1)) - (motion.matches ? 0 : viewportWidth * sequence.exit);
      strip.style.transform = `translate3d(${stripX}px, 0, 0)`;
      const focusX = viewportWidth / 2 - stripX;
      const nearest = cardCenters.reduce((best, center, i) => Math.abs(center - focusX) < Math.abs(cardCenters[best] - focusX) ? i : best, 0);
      if (nearest !== activeCard) { activeCard = nearest; setActiveProject(nearest); }
      cards.forEach((card, index) => {
        const offset = THREE.MathUtils.clamp((cardCenters[index] - focusX) / viewportWidth, -1, 1);
        if (Math.abs(offset) === 1) return;
        card.style.setProperty("--orbit-angle", `${motion.matches ? 0 : offset * -12}deg`);
        card.style.setProperty("--orbit-scale", String(motion.matches ? 1 : 1 - Math.abs(offset) * 0.12));
        card.style.setProperty("--image-shift", `${motion.matches ? 0 : offset * -3}%`);
      });

      // While the gallery is up, WORK stays at full colour but drops behind the cards (never on top of them).
      const galleryUp = projectOpacity * (1 - sequence.exit);
      const lettersVisible = 1;
      if (galleryUp > 0.05) stage.dataset.gallery = "true";
      else delete stage.dataset.gallery;
      letters.forEach((letter, index) => {
        const position = sampleWorkLetter(Math.floor(index / LETTER_COPIES), index % LETTER_COPIES, sequence.intro + sequence.gallery * 1.4, state.cameraZ, motion.matches, sequence.gather);
        const opacity = position.opacity * lettersVisible;
        letter.style.opacity = String(opacity);
        if (!opacity) return;
        letter.style.transform = `translate(-50%, -50%) translate3d(${viewportWidth / 2 + position.x * letterUnit}px, ${viewportHeight / 2 + position.y * letterUnit}px, 0) scale(${position.size / 0.32})`;
      });

      mouse.x = THREE.MathUtils.damp(mouse.x, mouse.targetX, 8, dt);
      mouse.y = THREE.MathUtils.damp(mouse.y, mouse.targetY, 8, dt);

      camera.position.set(mouse.x * 0.45, mouse.y * 0.35, state.cameraZ);
      camera.rotation.z = -mouse.x * 0.025;
      canvas.style.opacity = state.tunnelOpacity;
      entry.style.opacity = String(state.entryOpacity);
      entry.inert = state.entryOpacity < 0.2;

      // Smooth upward lift: the work tunnel ascends, revealing the pristine black section
      tunnelLift = state.lift;
      track.style.transform = `translate3d(0, ${(-state.lift * 100).toFixed(3)}vh, 0)`;

      if (state.lift < 0.999) {
        tunnelCards.update({
          time: time * 0.001,
          cameraZ: state.cameraZ,
          progress: playhead.progress,
          dt,
          mouse,
          reducedMotion: motion.matches,
        });
        renderer.render(scene, camera);
        renderedCameraZ = state.cameraZ;
      }

      if (!motion.matches && state.lift < 0.999) {
        wake();
      } else if (playhead.progress !== progress) {
        wake();
      }
    }

    function wake() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
    }

    const resize = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      viewportWidth = width;
      viewportHeight = height;
      letterUnit = Math.min(height, width * 1.05);
      if (lettersRef.current) lettersRef.current.style.fontSize = `${letterUnit * 0.32}px`;
      cardCenters = [...strip.children].map(card => card.offsetLeft + card.offsetWidth / 2);
      renderer.setSize(width, height, false);
      renderedCameraZ = null;
      const aspect = width / Math.max(1, height);
      camera.aspect = aspect;
      camera.fov = aspect < 1
        ? Math.min(72, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) * (1 / Math.max(aspect, 0.42)))))
        : 50;
      camera.updateProjectionMatrix();
      trigger.refresh();
      wake();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    observer.observe(root);

    const intersection = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    }, { threshold: 0 });
    intersection.observe(stage);

    document.addEventListener("visibilitychange", wake);
    motion.addEventListener("change", wake);
    const unbindTheme = bindSceneTheme(scene, renderer, {
      darkBackground: "#101413", alpha: 0,
      invalidate: () => { renderedCameraZ = null; wake(); },
    });
    // Keep preview photographs in their original colors in either theme.
    const tunnelCards = createTunnelCards(scene, () => { renderedCameraZ = null; wake(); });
    resize();
    // Compile shaders now, behind the page loader, so the first scroll into the tunnel does not stall.
    renderer.compile(scene, camera);
    root.dataset.webgl = "ready";

    return () => {
      stage.removeEventListener("pointermove", handlePointerMove);
      stage.removeEventListener("pointerdown", handleGrabDown);
      stage.removeEventListener("pointermove", handleGrabMove);
      stage.removeEventListener("pointerup", handleGrabUp);
      stage.removeEventListener("pointercancel", handleGrabUp);
      unbindTheme();
      disposed = true;
      cancelAnimationFrame(frame);
      trigger.kill();
      observer.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", wake);
      motion.removeEventListener("change", wake);
      tunnelCards.dispose();
      scene.traverse(object => object.geometry?.dispose());
      materials.forEach(m => m.dispose());
      renderer.dispose();
    };
  }, [projectsKey]);

  return (
    <section id="work" className={styles.work} ref={rootRef} aria-label="Work — selected projects">
        {/* The entrance sign stays in document flow while the camera moves inside. */}
        <div className={styles.marquee} aria-hidden="true">
          <div className={styles.marqueeTrack}>
            {Array.from({ length: MARQUEE_COPIES }, (_, i) => (
              <span key={i}>I&apos;M STILL COOKING · THANKS FOR WATCHING ·&nbsp;</span>
            ))}
          </div>
        </div>

      <div className={styles.stage} ref={stageRef} data-sheet={sheetIndex !== null ? "open" : undefined}>
        <WorkLetters ref={lettersRef} />
        <WorkProjects ref={projectsRef} stripRef={stripRef} active={activeProject} onSelect={openSheet} />
        {sheetIndex !== null && <ProjectSheet index={sheetIndex} onClose={closeSheet} onNavigate={navigateSheet} />}
        <div className={styles.track} ref={trackRef}>
          {/* Layer 1: 3D Red Wireframe Tunnel */}
          <div className={styles.tunnelPane}>
            <canvas className={styles.canvas} ref={canvasRef} aria-hidden="true" />
            <div className={styles.entry} ref={entryRef}>
              <a
                href="#work"
                onClick={enterWork}
                className={`${styles.enter} cursor-target`}
                data-cursor-label="ENTER"
              >
                SCROLL TO ENTER <span>↓</span>
              </a>
              <span className={styles.chapter}>03 / SELECTED WORK</span>
            </div>
          </div>

        </div>

          {/* Galaxy stays behind the tunnel throughout the camera journey. */}
          <div className={styles.blackPane}>
            <Galaxy
              dpr={0.7}
              maxFps={30}
              transparent={false}
              lightMode={light}
              backgroundColor={light ? "#cfc5b8" : "#0b0706"}
              starColors={light ? ["#9c1128", "#a89c8e", "#bdb2a4", "#7a6f66"] : ["#ff2d5a", "#a91a34", "#ff6683", "#5a1a26"]}
              density={0.85}
              speed={0.55}
              starSpeed={0.3}
              glowIntensity={0.18}
              twinkleIntensity={0.4}
              flareIntensity={0.6}
              layers={3}
              mouseRepulsion={true}
              mouseInteraction={true}
              repulsionStrength={2}
              clickWarp={true}
              intro={false}
            />
          </div>
      </div>
    </section>
  );
}
