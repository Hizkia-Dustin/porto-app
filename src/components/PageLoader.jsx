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
// HZ is uncovered tile by tile as loading advances (a grid of covers over one painted monogram).
const TILE_COLS = 8;
const TILE_ROWS = 5;
const TILES = Array.from({ length: TILE_COLS * TILE_ROWS }, (_, index) => index);

export default function PageLoader() {
  const overlay = useRef(null);
  const counter = useRef(null);
  const leave = useRef(() => {});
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
    const later = (callback, ms) => {
      const timer = setTimeout(() => { timers.delete(timer); callback(); }, ms);
      timers.add(timer);
    };

    // The monogram's tiles: a random order to uncover them in, and a restless scan over the covered ones.
    const tiles = [...screen.querySelectorAll(`.${styles.tile}`)];
    const order = tiles.map((_, index) => index).sort(() => Math.random() - 0.5);
    let uncovered = 0;
    const uncover = (count) => {
      while (uncovered < count) {
        const tile = tiles[order[uncovered++]];
        tile.dataset.s = "flash";
        later(() => { tile.dataset.s = "open"; }, motion.matches ? 0 : 150);
      }
    };
    const scan = motion.matches ? 0 : setInterval(() => {
      const covered = tiles.filter((tile) => !tile.dataset.s);
      if (!covered.length) return;
      const tile = covered[Math.floor(Math.random() * covered.length)];
      tile.dataset.s = "blink";
      later(() => { if (tile.dataset.s === "blink") delete tile.dataset.s; }, 240);
    }, 90);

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
    // JavaScript runs, so the CSS fail-safe that hides a stuck loader is no longer needed.
    screen.style.animation = "none";
    // Without a GPU the 3D rooms show their static fallbacks, so there is nothing to preload or compile:
    // skip the 3D assets and the section warm-up, and let the sections mount on approach as usual.
    const lite = softwareGpu();
    let leaving = false;
    // At 100% (or on skip) the loader wipes off upward, the complete HZ riding up with it.
    const wipeOut = (hold = 0) => {
      if (disposed || completed || leaving) return;
      leaving = true;
      clearInterval(scan);
      if (motion.matches) { finish(); return; }
      exitTimeline = gsap.timeline({ onComplete: finish, delay: hold })
        .to(counter.current, { opacity: 0, y: -12, duration: 0.3, ease: "power2.in" }, 0)
        .fromTo(screen, { clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 100% 0%)", duration: 0.95, ease: "power3.inOut" }, 0.1)
        .to(screen.querySelector(`.${styles.mark}`), { yPercent: -60, duration: 0.95, ease: "power3.inOut" }, 0.1);
    };
    leave.current = () => wipeOut();
    const onKey = (event) => { if (event.key === "Escape") wipeOut(); };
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
          uncover(Math.round(progress.value / 100 * tiles.length));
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

    const complete = () => {
      if (disposed || completed || leaving) return;
      update(100);
      clearInterval(scan);
      uncover(tiles.length);
      setReady(true);
      // A beat on the finished HZ, then the wipe.
      wipeOut(0.55);
    };
    const reveal = async () => {
      await assets;
      if (disposed || completed) return;
      if (!lite) await sectionsReady();
      // One idle frame so the freshly compiled scenes settle before the page is revealed.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      complete();
    };
    reveal();
    // Failed assets or a slow connection must never trap the visitor: reveal the page anyway.
    const watchdog = setTimeout(complete, 20000);
    timers.add(watchdog);

    return () => {
      disposed = true;
      clearInterval(scan);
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
      <div className={styles.overlay} ref={overlay} data-page-loader data-lenis-prevent>
        {/* The monogram, painted from the first frame; covers lift off it tile by tile as loading advances. */}
        <div className={styles.markStage} aria-hidden="true">
          <div className={styles.mark} style={{ "--cols": TILE_COLS, "--rows": TILE_ROWS }}>
            <span>HZ</span>
            <div className={styles.tiles}>
              {TILES.map((index) => <i key={index} className={styles.tile} />)}
            </div>
          </div>
        </div>
        <span className={styles.status} role="status">{ready ? "Portfolio siap." : "Memuat portfolio Hizkia Dustin…"}</span>
        <div className={styles.counterMask} aria-hidden="true"><span ref={counter}>0%</span></div>
        {!ready && <button className={styles.skip} type="button" onClick={() => leave.current()}>Lewati intro</button>}
      </div>
      <noscript><style>{`.${styles.overlay}{display:none}`}</style></noscript>
    </>
  );
}
