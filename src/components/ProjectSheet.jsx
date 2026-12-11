"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { projects } from "../data/projects.mjs";
import { playSfx } from "../lib/sound";
import HzArrow from "./HzArrow";
import styles from "./ProjectSheet.module.css";

// Exhibit sheet: the clicked project's image on the left, an exhibit-label style sheet on the right.
// Pure typography and hairlines (no boxes), matching the contact-room callouts.
export default function ProjectSheet({ index, onClose, onNavigate }) {
  const closeRef = useRef(null);
  const leaveTimer = useRef(0);
  const [leaving, setLeaving] = useState(false);
  const project = projects[index];
  const total = projects.length;

  // Play the exit sequence (the entrance in reverse) before unmounting.
  const requestClose = useCallback(() => {
    if (leaving) return;
    playSfx("zoom-whoosh", { rate: 0.92 });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { onClose(); return; }
    setLeaving(true);
    leaveTimer.current = setTimeout(onClose, 1000);
  }, [leaving, onClose]);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") requestClose();
      else if (leaving) return;
      else if (event.key === "ArrowRight") onNavigate(1);
      else if (event.key === "ArrowLeft") onNavigate(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose, leaving, onNavigate]);

  const number = `${project.id} / ${String(total).padStart(2, "0")}`;
  // Each word keeps its letters together on wrap; start = the letter index the word begins at (stagger delay).
  const titleWords = project.title.split(" ").reduce((list, word) => {
    const previous = list.at(-1);
    return [...list, { word, start: previous ? previous.start + previous.word.length + 1 : 0 }];
  }, []);
  const rows = [
    ["STACK", project.stack?.length ? project.stack.join(" · ") : "—"],
    ["ROLE", project.role || "—"],
    ["YEAR", project.year || "—"],
  ];

  return (
    <div className={styles.sheet} data-lenis-prevent role="dialog" aria-modal="true" aria-labelledby="project-sheet-title" data-leaving={leaving || undefined} onClick={requestClose}>
      {/* Neon-style WORK that flickers on behind the sheet while it closes. */}
      <div className={styles.ghostWord} aria-hidden="true">WORK</div>
      <div className={styles.layout} onClick={(event) => event.stopPropagation()}>
        {/* key={index} replays the entrance for each project; the nav below stays mounted to keep focus. */}
        <figure className={styles.figure} key={`figure-${index}`}>
          <Image
            src={project.image}
            alt={`Preview ${project.title}`}
            fill
            sizes="(max-width: 900px) 92vw, 52vw"
            className={styles.image}
            style={project.imagePosition ? { objectPosition: project.imagePosition } : undefined}
            priority
          />
          <figcaption>{project.category}</figcaption>
        </figure>

        <article className={styles.copy}>
          <div className={styles.copy} key={`copy-${index}`}>
          <p className={styles.eyebrow}><span>{number}</span>{project.category}</p>
          <h3 id="project-sheet-title" className={styles.title} aria-label={project.title} style={{ "--n": project.title.length }}>
            {titleWords.map(({ word, start }, wordIndex) => (
              <span key={wordIndex} className={styles.word} aria-hidden="true">
                {[...word].map((char, i) => (
                  <span key={i} className={styles.char} style={{ "--i": start + i }}>{char}</span>
                ))}
              </span>
            ))}
          </h3>
          <i className={styles.rule} aria-hidden="true" />
          <p className={styles.description}>{project.description}</p>

          <dl className={styles.facts}>
            {rows.map(([label, value], i) => (
              <div key={label} style={{ "--row": i }}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          <section className={styles.insight} aria-label="Insight">
            <h4>INSIGHT</h4>
            <blockquote>{project.insight || "—"}</blockquote>
          </section>
          </div>

          <nav className={styles.actions} aria-label="Project navigation">
            {project.link ? (
              <a className="cursor-target" href={project.link} target="_blank" rel="noopener noreferrer" data-cursor-label="VISIT">VIEW LIVE <HzArrow direction="out" size={12} /></a>
            ) : null}
            {/* Pager: index, a tick per project (the current one drawn long in accent), total. */}
            <div className={styles.pager} role="group" aria-label={`Project ${number}`}>
              <button type="button" className="cursor-target" onClick={() => onNavigate(-1)} aria-label="Previous project" data-cursor-label="PREV"><HzArrow direction="left" size={14} /></button>
              <span className={styles.pagerNow}>{project.id}</span>
              <span className={styles.pagerTicks} aria-hidden="true">
                {projects.map(item => <i key={item.id} data-on={item.id === project.id} />)}
              </span>
              <span className={styles.pagerTotal}>{String(total).padStart(2, "0")}</span>
              <button type="button" className="cursor-target" onClick={() => onNavigate(1)} aria-label="Next project" data-cursor-label="NEXT"><HzArrow size={14} /></button>
            </div>
            <button type="button" ref={closeRef} className={`${styles.close} cursor-target`} onClick={requestClose} data-cursor-label="CLOSE" data-sfx="custom">CLOSE <kbd>ESC</kbd></button>
          </nav>
        </article>
      </div>
    </div>
  );
}
