import { projects } from "../data/projects.mjs";
import { contact, whatsappHref } from "../data/contact.mjs";
import { museumExhibits } from "../lib/aboutExhibits.mjs";
import { SITE } from "../lib/site.mjs";
import { MODEL_CREDITS, MUSIC_CREDITS, STACK_CREDITS } from "../lib/credits.mjs";
import CreditsRoll from "./CreditsRoll";
import styles from "./Portfolio.module.css";

// After the Contact room: a visible end-credits roll (3D models, music, contact), plus a text
// transcript of the 3D rooms for crawlers that do not run JavaScript and for screen readers.
// The rooms draw this copy on canvas; the transcript repeats the same words, no extras.
export default function SiteIndex() {
  const groups = [
    {
      title: "3D models",
      rows: MODEL_CREDITS.map(([title, author, href, license]) => ({ key: href, name: author, role: `${title} · ${license}`, href, external: true })),
    },
    {
      title: "Music",
      rows: MUSIC_CREDITS.map(([title, artist, href, license]) => ({ key: title, name: artist, role: license ? `${title} · ${license}` : title, href, external: true })),
    },
    {
      title: "Built with",
      rows: STACK_CREDITS.map(([name, role]) => ({ key: name, name, role })),
    },
    {
      title: "Contact",
      rows: [
        contact.email && { key: "email", name: "Email", role: contact.email, href: `mailto:${contact.email}` },
        contact.whatsapp && { key: "wa", name: "WhatsApp", role: "Chat langsung", href: whatsappHref(), external: true },
        { key: "in", name: "LinkedIn", role: contact.linkedin.handle, href: contact.linkedin.href, external: true },
        { key: "ig", name: "Instagram", role: contact.instagram.handle, href: contact.instagram.href, external: true },
        { key: "gh", name: "GitHub", role: contact.github.handle, href: contact.github.href, external: true },
        { key: "cv", name: "CV", role: "Download PDF", href: SITE.cv },
      ].filter(Boolean),
    },
  ].filter(group => group.rows.length);

  return (
    <>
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
      </div>
      <CreditsRoll groups={groups} closing={"Thanks for\nvisiting."} signature={`— ${SITE.name}`} />
    </>
  );
}
