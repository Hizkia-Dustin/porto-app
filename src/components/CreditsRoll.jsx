"use client";

import { useEffect, useRef } from "react";
import styles from "./CreditsRoll.module.css";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

// End-credits roll after the Contact room: groups of "name | role" lines climb through the viewport
// as you scroll, the line at the centre lit like the current lyric, then a closing line resolves
// letter by letter. Without JS (or with reduced motion) it is a plain static list.
export default function CreditsRoll({ groups, closing, signature }) {
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const closingRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    const list = listRef.current;
    const closingEl = closingRef.current;
    if (!root || !list || !closingEl) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;

    const lines = [...list.querySelectorAll("[data-line]")].map(el => ({
      el,
      mid: 0,
      half: 0,
      // Credit pairs split apart sideways away from the centre, like a crawl stretching at its edges.
      name: el.matches("li") ? el.children[0] : null,
      role: el.matches("li") ? el.children[1] : null,
      // Headings re-scramble each time they reach the centre.
      label: el.matches("h2, h3") ? el.textContent : null,
      lit: false,
    }));
    let viewport = 0;
    let spread = 0;
    let start = 0;
    let travel = 0;
    let target = 0;
    let shift = 0;
    let frame = 0;
    let last = 0;
    let resolved = false;
    let closingFrame = 0;
    const timers = new Set();

    function scramble(el, text, duration, done) {
      const begin = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - begin) / duration);
        const shown = Math.floor(t * text.length);
        el.textContent = text.slice(0, shown) + [...text.slice(shown)]
          .map(ch => (/\s/.test(ch) ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join("");
        if (t < 1) { const id = requestAnimationFrame(tick); timers.add(id); done?.(id); }
      };
      tick(begin);
    }

    function measure() {
      viewport = window.innerHeight;
      spread = Math.min(140, window.innerWidth * 0.09);
      for (const line of lines) { line.half = line.el.offsetHeight / 2; line.mid = line.el.offsetTop + line.half; }
      const closingBox = closingEl.offsetTop + closingEl.offsetHeight / 2;
      start = viewport * 0.92;
      // End with the closing line centred; scroll 1:1 with the roll so it reads at reading speed.
      travel = start - (viewport / 2 - closingBox);
      root.style.height = `${viewport + travel}px`;
      readScroll();
      shift = target;
      wake();
    }

    function readScroll() {
      const top = root.getBoundingClientRect().top;
      // Fog over the Contact room's bottom edge only once the roll starts to rise, never while the room is in use.
      root.style.setProperty("--fog", Math.min(1, Math.max(0, (viewport - top) / (viewport * 0.3))).toFixed(3));
      const progress = travel > 0 ? Math.min(1, Math.max(0, -top / travel)) : 0;
      target = start - progress * travel;
    }

    function resolveClosing(on) {
      if (on === resolved) return;
      resolved = on;
      cancelAnimationFrame(closingFrame);
      closingEl.dataset.on = String(on);
      if (on) scramble(closingEl.firstChild, closing, 1100, id => { closingFrame = id; });
    }

    function draw(now) {
      frame = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      // A little inertia: the roll glides after the wheel stops instead of stepping with it.
      shift += (target - shift) * (1 - Math.exp(-dt * 9));
      if (Math.abs(target - shift) < 0.2) shift = target;
      list.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0)`;
      const centre = viewport / 2 - shift;
      for (const line of lines) {
        const signed = (line.mid - centre) / (viewport * 0.44);
        const away = Math.min(1, Math.abs(signed));
        const ease = away * away;
        const style = line.el.style;
        style.opacity = String(Math.max(0.06, 1 - away * 1.05));
        // Lines bunch together near the centre and drift apart toward the edges.
        style.transform = `translate3d(0, ${(signed * ease * 26).toFixed(2)}px, 0) scale(${(1 - ease * 0.06).toFixed(3)})`;
        style.filter = away > 0.25 ? `blur(${((away - 0.25) * 6).toFixed(2)}px)` : "";
        if (line.name) {
          line.name.style.transform = `translate3d(${(-ease * spread).toFixed(1)}px, 0, 0)`;
          line.role.style.transform = `translate3d(${(ease * spread).toFixed(1)}px, 0, 0)`;
        }
        // One line lit at a time, like the current lyric.
        const lit = Math.abs(line.mid - centre) < line.half;
        if (lit !== line.lit) {
          line.lit = lit;
          line.el.dataset.active = String(lit);
          if (lit && line.label) scramble(line.el, line.label, 520);
        }
      }
      const closingMid = closingEl.offsetTop + closingEl.offsetHeight / 2;
      resolveClosing(Math.abs(closingMid - centre) < viewport * 0.22);
      if (shift !== target) wake();
    }

    function wake() { if (!frame) frame = requestAnimationFrame(draw); }
    const onScroll = () => { readScroll(); wake(); };

    root.dataset.rolling = "true";
    closingEl.dataset.on = "false";
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(closingFrame);
      timers.forEach(id => cancelAnimationFrame(id));
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      delete root.dataset.rolling;
      root.style.height = "";
      root.style.removeProperty("--fog");
      list.style.transform = "";
      for (const line of lines) {
        line.el.style.opacity = line.el.style.transform = line.el.style.filter = "";
        if (line.name) line.name.style.transform = line.role.style.transform = "";
        if (line.label) line.el.textContent = line.label;
        delete line.el.dataset.active;
      }
      closingEl.firstChild.textContent = closing;
      delete closingEl.dataset.on;
    };
  }, [closing]);

  return (
    <footer className={styles.roll} ref={rootRef} aria-labelledby="credits-title">
      <div className={styles.stage}>
        <div className={styles.list} ref={listRef}>
          <h2 className={styles.heading} id="credits-title" data-line>Credits</h2>
          {groups.map(group => (
            <section key={group.title} className={styles.group} aria-label={group.title}>
              <h3 className={styles.groupTitle} data-line>{group.title}</h3>
              <ul>
                {group.rows.map(row => (
                  <li key={row.key} className={styles.line} data-line>
                    <span className={styles.name}>{row.name}</span>
                    {row.href
                      ? <a className={styles.role} href={row.href} {...(row.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{row.role}</a>
                      : <span className={styles.role}>{row.role}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className={styles.closing} ref={closingRef} data-line><span>{closing}</span><small>{signature}</small></p>
        </div>
      </div>
    </footer>
  );
}
