"use client";

import { useEffect, useRef, useState } from "react";
import { useLenis } from "lenis/react";
import gsap from "gsap";
import { MOUNT_SECTIONS_EVENT } from "./ViewportGate";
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

export default function PageLoader() {
  const overlay = useRef(null);
  const counter = useRef(null);
  const skip = useRef(() => {});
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
    skip.current = finish;
    const onKey = (event) => { if (event.key === "Escape") finish(); };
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
        value, duration: motion.matches ? 0 : 0.3, ease: "power2.out",
        onUpdate: () => { counter.current.textContent = `${Math.round(progress.value)}%`; },
      });
    };

    // Phase 1 (0-80%): fonts, hero images, every 3D asset and the section code.
    const images = [...(content?.querySelectorAll("img:not([loading='lazy'])") ?? [])];
    const tasks = [
      document.fonts.ready,
      ...images.map((image) => image.decode().catch(() => {})),
      ...PRELOAD.map((url) => fetch(url).then((response) => response.blob()).catch(() => {})),
      ...CHUNKS.map((load) => load().catch(() => {})),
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

    const reveal = async () => {
      await assets;
      if (disposed || completed) return;
      await sectionsReady();
      // One idle frame so the freshly compiled scenes settle before the curtains lift.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (disposed || completed) return;
      if (motion.matches) { finish(); return; }
      update(100);
      exitTimeline = gsap.timeline({ onComplete: finish })
        .to(screen.querySelector(`.${styles.mark}`), {
          opacity: 1, scale: 1, duration: 0.3, ease: "expo.out",
        }, 0)
        .to(screen.querySelectorAll(`.${styles.meta}, .${styles.counterMask}`), {
          opacity: 0, y: -16, duration: 0.18, ease: "power2.in",
        }, 0.15)
        .to(screen.querySelectorAll(`.${styles.slice} span`), {
          yPercent: -110, duration: 0.32, stagger: 0.025, ease: "power3.inOut",
        }, 0.2)
        .to(screen.querySelectorAll(`.${styles.curtain}`), {
          yPercent: -101, duration: 0.42, stagger: 0.03, ease: "power4.inOut",
        }, 0.28);
    };
    reveal();
    // Failed assets, a slow connection or an interrupted animation must never trap the visitor.
    const watchdog = setTimeout(finish, 20000);
    timers.add(watchdog);

    return () => {
      disposed = true;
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
        <div className={styles.curtains} aria-hidden="true">
          {[0, 1, 2, 3].map((panel) => <div className={styles.curtain} key={panel} />)}
        </div>
        <span className={styles.status} role="status">Memuat portfolio Hizkia Dustin…</span>
        <div className={`${styles.meta} ${styles.identity}`} aria-hidden="true">HIZKIA DUSTIN<span>DESIGN & CODE</span></div>
        <div className={styles.mark} aria-hidden="true">
          {[0, 1, 2, 3].map((slice) => (
            <div className={styles.slice} style={{ "--slice": slice }} key={slice}><span>HZ</span></div>
          ))}
        </div>
        <div className={`${styles.meta} ${styles.caption}`} aria-hidden="true">LEARN FROM<br />EVERYWHERE.</div>
        <div className={styles.counterMask} aria-hidden="true"><span ref={counter}>0%</span></div>
        <button className={styles.skip} type="button" onClick={() => skip.current()}>Lewati intro</button>
      </div>
      <noscript><style>{`.${styles.overlay}{display:none}`}</style></noscript>
    </>
  );
}
