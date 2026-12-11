import { projects } from "../data/projects.mjs";
import { contact } from "../data/contact.mjs";
import { museumExhibits } from "../lib/aboutExhibits.mjs";
import { SITE } from "../lib/site.mjs";
import { STATUES } from "../lib/statueList.mjs";
import styles from "./Portfolio.module.css";

// Server-rendered text transcript of the 3D rooms (About museum, Work tunnel, Contact room).
// The rooms draw their copy on canvas after JavaScript loads; this gives search engines and
// screen readers the same content in the first HTML response. Same words as the rooms, no extras.
export default function SiteIndex() {
  return (
    <div className={styles.srOnly}>
      <section aria-labelledby="index-about">
        <h2 id="index-about">About — {SITE.name}</h2>
        <p>
          I’m a UI/UX enthusiast and frontend developer who loves turning ideas into meaningful, human experiences.
          I explore the space between design and code, bringing ideas to life through thoughtful interfaces,
          purposeful motion, and the details that make a website feel special. Always learning.
        </p>
        <h3>Tech stack</h3>
        <p>HTML, CSS, JavaScript · React, Next.js · GSAP, Three.js</p>
        <h3>Design tools</h3>
        <p>Figma · Canva · Layout, Typography, UI/UX</p>
        {museumExhibits.map(exhibit => (
          <article key={exhibit.title}>
            <h3>{exhibit.title} — {exhibit.category}</h3>
            <p>{exhibit.overview}</p>
            <ul>
              {exhibit.rows.map(row => (
                <li key={row.title}><strong>{row.title}</strong> ({row.role}): {row.description}</li>
              ))}
            </ul>
          </article>
        ))}
      </section>
      <section aria-labelledby="index-work">
        <h2 id="index-work">Selected work</h2>
        {projects.map(project => (
          <article key={project.id}>
            <h3>{project.title} — {project.category}</h3>
            <p>{project.description}</p>
            <p>{project.role} · {project.year} · {project.stack.join(", ")}</p>
            {project.insight && <p>{project.insight}</p>}
            {project.link && <a href={project.link}>View {project.title} live</a>}
          </article>
        ))}
      </section>
      <section aria-labelledby="index-contact">
        <h2 id="index-contact">Contact</h2>
        <ul>
          {contact.email && <li><a href={`mailto:${contact.email}`}>Email</a></li>}
          <li><a href={contact.linkedin.href}>LinkedIn {contact.linkedin.handle}</a></li>
          <li><a href={contact.instagram.href}>Instagram {contact.instagram.handle}</a></li>
          <li><a href={contact.github.href}>GitHub {contact.github.handle}</a></li>
          <li><a href={SITE.cv}>Download CV (PDF)</a></li>
        </ul>
      </section>
      <section aria-labelledby="index-credits">
        <h2 id="index-credits">3D credits</h2>
        <ul>
          {STATUES.map(statue => (
            <li key={statue.id}><a href={statue.href}>{statue.title}</a> by {statue.author} ({statue.license}), decimated and re-coloured.</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
