"use client";

import { useEffect, useRef, useState } from "react";
import { useLenis } from "lenis/react";
import gsap from "gsap";
import { MOUNT_SECTIONS_EVENT } from "./ViewportGate";
import { softwareGpu } from "../lib/gpu.mjs";
import styles from "./PageLoader.module.css";

// Everything the 3D sections pull in later. Fetched (into the HTTP cache) while the loader is up,
// so scrolling never waits on the network.
const PRELOAD = [
  "/assets/contact-room/room.glb?v=6",
  "/fonts/Coluna.otf",
  "/assets/work/sadar-edu.jpg",
  "/assets/work/akseskota.png",
  "/assets/work/bungkok.jpg",
  "/assets/work/gki-pakuwon.jpg",
  "/assets/work/heal-fstival.jpg",
  "/assets/work/infantry-vokasi.jpg",
  "/assets/work/infantry-workshirt.jpg",
];
// Code for the gated sections, loaded in parallel with the assets.
const CHUNKS = [() => import("./AboutAtrium"), () => import("./WorkSection"), () => import("./ContactRoom")];
// The three gated sections report data-webgl="ready" (or "unavailable") once built and compiled.
const SECTION_COUNT = 3;
// Corridor depth in px; matches --depth in PageLoader.module.css.
const DEPTH = 2400;

export default function PageLoader() {
  const overlay = useRef(null);
  const counter = useRef(null);
  const tunnelCanvas = useRef(null);
  const startButton = useRef(null);
  const enter = useRef(() => {});
  const [ready, setReady] = useState(false);
  const [finished, setFinished] = useState(false);
  const lenis = useLenis();

  useEffect(() => {
    if (finished || !lenis || lenis.isStopped) return;
    lenis.stop();
    return () => lenis.start();
  }, [finished, lenis]);

  useEffect(() => {
    const screen = overlay.current;
    const content = document.getElementById("home");
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const previousInert = content?.inert ?? false;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let completed = false;
    let exitTimeline;
    let countTween;
    const timers = new Set();
    const progress = { value: 0 };

    // The loader always reveals the top of the page. Restoring a deep scroll position on refresh would
    // land inside sections whose 3D scenes have not mounted yet (a bare red page).
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (!window.location.hash) window.scrollTo(0, 0);
    root.style.overflow = "hidden";
    if (content) content.inert = true;

    const restore = () => {
      root.style.overflow = previousOverflow;
      if (content) content.inert = previousInert;
    };
    const finish = () => {
      if (disposed || completed) return;
      completed = true;
      exitTimeline?.kill();
      countTween?.kill();
      timers.forEach(clearTimeout);
      restore();
      setFinished(true);
    };
    // JavaScript runs, so the CSS fail-safe that hides a stuck loader is no longer needed: START decides.
    screen.style.animation = "none";
    // At 100%, with every asset loaded and the 3D sections compiled, the corridor becomes the Work
    // tunnel itself and its project cards fly out (WebGL). Before that, and without a GPU, the light
    // CSS corridor stays. The module downloads now so it is ready at 100%.
    // Without a GPU the 3D rooms show their static fallbacks, so there is nothing to preload or compile:
    // skip the 3D assets and the section warm-up, and let the sections mount on approach as usual.
    const lite = softwareGpu();
    const tunnel = { cameraZ: 8 };
    let stopTunnel = () => {};
    const tunnelModule = lite ? null : import("../lib/loaderTunnel").catch(() => null);
    const startTunnel = () => tunnelModule?.then((module) => {
      if (!module || disposed || completed || entering) return;
      try {
        stopTunnel = module.startLoaderTunnel(tunnelCanvas.current, screen, tunnel);
        screen.dataset.gl = "on";
      } catch { /* WebGL refused: keep the CSS corridor. */ }
    });
    let entering = false;
    // START: the click is also the gesture that lets the browser play the music.
    const walkIn = () => {
      if (disposed || completed || entering) return;
      entering = true;
      countTween?.kill();
      if (motion.matches) { finish(); return; }
      screen.dataset.state = "enter";
      exitTimeline = gsap.timeline({ onComplete: finish })
        .to(screen.querySelectorAll(`.${styles.counterMask}, .${styles.start}`), {
          opacity: 0, y: -12, duration: 0.3, stagger: 0.03, ease: "power2.in",
        }, 0)
        // Glide down the corridor, easing in and out, while HZ comes a little closer...
        .to(screen.querySelector(`.${styles.camera}`), {
          z: DEPTH * 0.72, duration: 1.9, ease: "power2.inOut",
        }, 0.05)
        .to(tunnel, { cameraZ: -12, duration: 1.9, ease: "power2.inOut" }, 0.05)
        .fromTo(screen.querySelector(`.${styles.sign}`), { scale: 1 }, { scale: 1.7, duration: 1.9, ease: "power2.inOut" }, 0.05)
        // ...while the corridor dissolves into the page.
        .to(screen, { opacity: 0, duration: 0.6, ease: "power1.in" }, 1.4);
    };
    enter.current = walkIn;
    const onKey = (event) => { if (event.key === "Escape") walkIn(); };
    document.addEventListener("keydown", onKey);
    motion.addEventListener("change", finish);

    const delay = (ms) => new Promise((resolve) => {
      const timer = setTimeout(() => { timers.delete(timer); resolve(); }, ms);
      timers.add(timer);
    });
    const update = (value) => {
      if (disposed || completed) return;
      countTween?.kill();
      countTween = gsap.to(progress, {
        value, duration: motion.matches ? 0 : 0.45, ease: "power2.out",
        onUpdate: () => {
          counter.current.textContent = `${Math.round(progress.value)}%`;
        },
      });
    };

    // Phase 1 (0-80%): fonts, hero images, every 3D asset and the section code.
    const images = [...(content?.querySelectorAll("img:not([loading='lazy'])") ?? [])];
    const tasks = [
      document.fonts.ready,
      ...images.map((image) => image.decode().catch(() => {})),
      ...(lite ? [] : PRELOAD.map((url) => fetch(url).then((response) => response.blob()).catch(() => {}))),
      ...(lite ? [] : CHUNKS.map((load) => load().catch(() => {}))),
    ];
    let settled = 0;
    const assets = Promise.allSettled(tasks.map((task) => Promise.resolve(task).finally(() => {
      settled += 1;
      update(settled / tasks.length * 80);
    })));

    // Phase 2 (80-100%): mount the 3D sections behind the loader and wait until each one is built.
    const sectionsReady = () => new Promise((resolve) => {
      const count = () => document.querySelectorAll('[data-webgl="ready"], [data-webgl="unavailable"]').length;
      const check = () => {
        const done = count();
        update(80 + Math.min(done, SECTION_COUNT) / SECTION_COUNT * 20);
        if (done >= SECTION_COUNT) { watcher.disconnect(); resolve(); }
      };
      const watcher = new MutationObserver(check);
      watcher.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-webgl"] });
      window.__hzSectionsRequested = true;
      window.dispatchEvent(new Event(MOUNT_SECTIONS_EVENT));
      check();
    });

    const showStart = () => {
      if (disposed || completed || screen.dataset.state !== "loading") return;
      update(100);
      screen.dataset.state = "ready";
      setReady(true);
      startTunnel();
      requestAnimationFrame(() => startButton.current?.focus({ preventScroll: true }));
    };
    const reveal = async () => {
      await assets;
      if (disposed || completed) return;
      if (!lite) await sectionsReady();
      // One idle frame so the freshly compiled scenes settle before START appears.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      showStart();
    };
    reveal();
    // Failed assets or a slow connection must never trap the visitor: offer START anyway.
    const watchdog = setTimeout(showStart, 20000);
    timers.add(watchdog);

    return () => {
      disposed = true;
      stopTunnel();
      exitTimeline?.kill();
      countTween?.kill();
      timers.forEach(clearTimeout);
      document.removeEventListener("keydown", onKey);
      motion.removeEventListener("change", finish);
      restore();
    };
  }, []);

  if (finished) return null;

  return (
    <>
      <div className={styles.overlay} ref={overlay} data-page-loader data-lenis-prevent data-state="loading">
        {/* A tiled museum corridor in CSS 3D: floor, ceiling and walls recede to an end wall. */}
        <div className={styles.room} aria-hidden="true">
          <div className={styles.drift}>
            <div className={styles.camera}>
              <div className={`${styles.plane} ${styles.floor}`} />
              <div className={`${styles.plane} ${styles.ceiling}`} />
              <div className={`${styles.plane} ${styles.wallLeft}`} />
              <div className={`${styles.plane} ${styles.wallRight}`} />
              <div className={styles.endWall}><span>HZ</span></div>
            </div>
          </div>
          <div className={styles.fog} />
        </div>
        <canvas className={styles.tunnel} ref={tunnelCanvas} aria-hidden="true" />
        <div className={styles.sign} aria-hidden="true">HZ</div>
        <span className={styles.status} role="status">{ready ? "Portfolio siap. Tekan Start untuk masuk." : "Memuat portfolio Hizkia Dustin…"}</span>
        <div className={styles.counterMask} aria-hidden="true"><span ref={counter}>0%</span></div>
        <div className={styles.start} data-on={ready}>
          <button ref={startButton} className={`${styles.startButton} cursor-target`} type="button" data-cursor-label="ENTER" data-sfx="none" aria-label="Start: masuk ke portfolio, musik menyala" onClick={() => enter.current()} disabled={!ready} tabIndex={ready ? 0 : -1}>
            <span>START</span>
          </button>
        </div>
        {!ready && <button className={styles.skip} type="button" onClick={() => enter.current()}>Lewati intro</button>}
      </div>
      <noscript><style>{`.${styles.overlay}{display:none}`}</style></noscript>
    </>
  );
}
