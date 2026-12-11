import { projects } from "../data/projects.mjs";
import { contact } from "../data/contact.mjs";
import { museumExhibits } from "../lib/aboutExhibits.mjs";
import { SITE } from "../lib/site.mjs";
import { STATUES } from "../lib/statueList.mjs";
import styles from "./SiteIndex.module.css";

// Catalogue index after the Contact room: the same words the 3D rooms draw on canvas, printed as a
// museum catalogue so they are in the first HTML response (search engines, no-JS, screen readers)
// and readable on the page. Server component; no extra copy beyond what the rooms already say.
export default function SiteIndex() {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    <footer className={styles.index} aria-labelledby="index-title">
      <div className={styles.rule}>
        <span>10 / INDEX</span>
        <span>CATALOGUE OF THE COLLECTION</span>
        <a href="#home">BACK TO TOP ↑</a>
      </div>
      <h2 className={styles.title} id="index-title">Index<em>.</em></h2>

      <nav className={styles.rooms} aria-label="Rooms">
        <a href="#about">02 About</a>
        <a href="#work">03 Work</a>
        <a href="#contact">04 Contact</a>
      </nav>

      <section className={styles.about} aria-labelledby="index-about">
        <h3 className={styles.label} id="index-about">About — {SITE.name}</h3>
        <p className={styles.lede}>
          I’m a UI/UX enthusiast and frontend developer who loves turning ideas into meaningful, human experiences.
        </p>
        <p>
          I explore the space between design and code, bringing ideas to life through thoughtful interfaces,
          purposeful motion, and the details that make a website feel special. Always learning.
        </p>
        <dl className={styles.facts}>
          <div><dt>Tech stack</dt><dd>HTML, CSS, JavaScript · React, Next.js · GSAP, Three.js</dd></div>
          <div><dt>Design tools</dt><dd>Figma · Canva · Layout, Typography, UI/UX</dd></div>
          <div><dt>Based in</dt><dd>Bogor, Indonesia</dd></div>
        </dl>
      </section>

      <section className={styles.work} aria-labelledby="index-work">
        <h3 className={styles.label} id="index-work">Selected work — {pad(projects.length)} pieces</h3>
        <ol className={styles.entries}>
          {projects.map(project => (
            <li key={project.id}>
              <span className={styles.no}>{project.id}</span>
              <div>
                <h4>{project.title}</h4>
                <p className={styles.meta}>{project.category} · {project.role} · {project.year}</p>
                <p>{project.description}</p>
                {project.insight && <p className={styles.insight}>{project.insight}</p>}
                <p className={styles.meta}>{project.stack.join(" · ")}</p>
                {project.link && <a className={styles.more} href={project.link}>View {project.title} live →</a>}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.exhibits} aria-labelledby="index-exhibits">
        <h3 className={styles.label} id="index-exhibits">In the About museum</h3>
        <ol className={styles.entries}>
          {museumExhibits.map((exhibit, i) => (
            <li key={exhibit.title}>
              <span className={styles.no}>{pad(i + 4)}</span>
              <div>
                <h4>{exhibit.title}</h4>
                <p className={styles.meta}>{exhibit.category}</p>
                <p>{exhibit.overview}</p>
                <ul className={styles.rows}>
                  {exhibit.rows.map(row => (
                    <li key={row.title}><strong>{row.title}</strong> <span>{row.role}</span> {row.description}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.contact} aria-labelledby="index-contact">
        <h3 className={styles.label} id="index-contact">Contact</h3>
        <ul className={styles.links}>
          {contact.email && <li><a href={`mailto:${contact.email}`}>Email</a></li>}
          <li><a href={contact.linkedin.href}>LinkedIn {contact.linkedin.handle}</a></li>
          <li><a href={contact.instagram.href}>Instagram {contact.instagram.handle}</a></li>
          <li><a href={contact.github.href}>GitHub {contact.github.handle}</a></li>
          <li><a href={SITE.cv}>Download CV (PDF)</a></li>
        </ul>
      </section>

      <section className={styles.credits} aria-labelledby="index-credits">
        <h3 className={styles.label} id="index-credits">3D credits</h3>
        <ul>
          {STATUES.map(statue => (
            <li key={statue.id}><a href={statue.href}>{statue.title}</a> by {statue.author} ({statue.license}), decimated and re-coloured.</li>
          ))}
        </ul>
      </section>

      <p className={styles.colophon}>
        <span>© {SITE.name}</span>
        <span>Built with Next.js, Three.js &amp; GSAP</span>
      </p>
    </footer>
  );
}
