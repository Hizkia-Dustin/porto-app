"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import ScrollProgress from "./reactbits/ScrollProgress";
import ViewportGate, { MOUNT_SECTIONS_EVENT } from "./ViewportGate";
import { contactRoomScrollY } from "../lib/contactRoom.mjs";
import { useLenis } from "lenis/react";
import styles from "./Portfolio.module.css";
import ThemeToggle from "./ThemeToggle";
import SoundToggle from "./SoundToggle";
import { useTheme } from "../lib/theme";

const Topography = dynamic(() => import("./Topography"), { ssr: false });
const TargetCursor = dynamic(() => import("./TargetCursor"), { ssr: false });
const AboutAtrium = dynamic(() => import("./AboutAtrium"), { ssr: false });
const WorkSection = dynamic(() => import("./WorkSection"), { ssr: false });
const ContactRoom = dynamic(() => import("./ContactRoom"), { ssr: false });

const assets = "/assets/figma/red-hero";
const socialLinks = {
  GitHub: "https://github.com/Hizkia-Dustin",
  LinkedIn: "https://www.linkedin.com/in/hizkia-dustin-sitepu-b77501312/",
};

function RollingFace({ children, icon = false }) {
  return (
    <>
      <span className={`${styles.pillFace} ${icon ? styles.pillIcon : ""}`}>{children}</span>
      <span className={`${styles.pillFaceAlt} ${icon ? styles.pillIcon : ""}`} aria-hidden="true">
        {children}
      </span>
      <span className={styles.pillFill} aria-hidden="true" />
    </>
  );
}

export default function Portfolio() {
  const light = useTheme() === "light";
  const hero = useRef(null);
  const dialog = useRef(null);
  const [panel, setPanel] = useState("");
  const lenis = useLenis();

  // CONTACT jumps straight to the fully revealed room instead of the computer screen at the section's top.
  const goToContact = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.replaceState(null, "", "#contact");
    let tries = 0;
    const land = () => {
      const section = document.getElementById("contact");
      if (!section) {
        // Not mounted yet (sections mount on approach): ask for it and try again next frame.
        window.__hzSectionsRequested = true;
        window.dispatchEvent(new Event(MOUNT_SECTIONS_EVENT));
        if (tries++ < 120) requestAnimationFrame(land);
        return;
      }
      const y = contactRoomScrollY(section);
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo({ top: y, behavior: "instant" });
      document.getElementById("contact-title")?.focus({ preventScroll: true });
    };
    land();
  };

  useEffect(() => {
    const element = hero.current;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      element.style.setProperty("--hero-scale", width < 1024 ? "1" : String(width / 1440));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function openPanel(name) {
    setPanel(name);
    dialog.current.showModal();
  }

  return (
    <main className={styles.page} id="home" aria-label="Hizkia Dustin portfolio">
      <TargetCursor
        targetSelector="a, button, .cursor-target, [tabindex='0']"
        cursorColor="#ffffff"
        cursorColorOnTarget="#ffffff"
        blendMode="difference"
        size={34}
        cornerSize={10}
        thickness={2.5}
        padding={4}
        hoverDuration={0.2}
      />
      <ScrollProgress position="both" color={light ? "#9c1128" : "#ff2d5a"} trackColor={light ? "rgba(38, 31, 29, 0.14)" : "rgba(243, 233, 226, 0.12)"} thickness={3} />
      <section className={styles.hero} ref={hero} aria-label="Portfolio introduction">
      <div className={styles.artboard}>
        <header className={styles.header}>
          {/* Keep exported SVGs at their native dimensions; scale the artboard as a unit. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.headerLines} src={`${assets}/1b2a8.svg`} alt="" aria-hidden="true" />
          <a className={`${styles.logo} cursor-target`} href="#home" data-cursor-label="HOME" aria-label="HZ — Home">HZ</a>
          <div className={styles.intro}>
            <div className={`${styles.pillCell} ${styles.introTop} cursor-target`} tabIndex={0} data-cursor-label="ROLE" aria-label="UI/UX enthusiast">
              <RollingFace>UI/UX ENTHUSIAST</RollingFace>
            </div>
            <a
              className={`${styles.pillCell} ${styles.introBottom} cursor-target`}
              href="/CV-Hizkia-Dustin-Sitepu.pdf"
              download="CV-Hizkia-Dustin-Sitepu.pdf"
              data-cursor-label="PDF"
              aria-label="Download CV Hizkia Dustin Sitepu (PDF)"
            >
              <RollingFace>DOWNLOAD CV</RollingFace>
            </a>
          </div>
          <div className={styles.socials}>
            {[
              ["GitHub", "41fa7.png"],
              ["LinkedIn", "75785.png"],
            ].map(([name, image]) => socialLinks[name] ? (
              <a className={`${styles.pillCell} cursor-target`} key={name} href={socialLinks[name]} target="_blank" rel="noopener noreferrer" data-cursor-label={name.toUpperCase()} aria-label={name}>
                <RollingFace icon>
                  <Image src={`${assets}/${image}`} width={28} height={28} alt="" />
                </RollingFace>
              </a>
            ) : (
              <button className={`${styles.pillCell} cursor-target`} key={name} type="button" onClick={() => openPanel(name)} data-cursor-label={name.toUpperCase()} aria-label={`${name} — tautan belum diisi`}>
                <RollingFace icon>
                  <Image src={`${assets}/${image}`} width={28} height={28} alt="" />
                </RollingFace>
              </button>
            ))}
          </div>
          <ThemeToggle />
          <SoundToggle />
          <nav className={styles.nav} aria-label="Main navigation">
            <a className="cursor-target" href="#about" data-cursor-label="ABOUT">ABOUT</a>
            <a className="cursor-target" href="#work" onClick={event => { if (lenis && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); lenis.scrollTo("#work", { duration: 1.5 }); history.replaceState(null, "", "#work"); } }} data-cursor-label="WORK">WORK</a>
            <a className="cursor-target" href="#contact" onClick={goToContact} data-cursor-label="CONTACT">CONTACT</a>
          </nav>
        </header>
        <section className={styles.emptyStage} aria-label="Interactive topographic hero">
          {/* The page's one real heading: the hero is drawn, so search engines and screen readers get it here. */}
          <h1 className={styles.srOnly}>Hizkia Dustin Sitepu — Creative Developer &amp; UI/UX Enthusiast</h1>
          <div className={styles.topography}>
            <Topography
              dpr={1.25}
              color={light ? "#9c1128" : "#ff2d5a"}
              lineCount={22}
              lineWidth={1.2}
              elevation={1}
              foreground={0.2}
              tilt={32}
              speed={0.25}
              direction="forward"
              glow={0.6}
              depthOfField={0.4}
              fog={0.35}
              hoverEffect="lift"
              clickEffect="pulse"
              majorLines
              scale={1}
              detail={0.35}
              morph={0.2}
              brightness={1}
              markers="none"
              glitch={0}
              opacity={1}
              mouseInteraction
              mouseRadius={1}
              mouseStrength={0.6}
              trail={0.3}
              parallax={0.5}
              intro
              lightMode={light}
            />
          </div>
          <div className={styles.topographyShade} aria-hidden="true" />
        </section>
        <div className={`${styles.marquee} cursor-target`} tabIndex={0} data-cursor-label="PAUSE" aria-label="I'm still cooking. Thanks for watching. Fokuskan atau arahkan kursor untuk menjeda.">
          <div className={styles.track} aria-hidden="true">
            {[0, 1, 2, 3].map((copy) => (
              <div className={styles.marqueeGroup} key={copy}>
                <span>I&apos;M STILL COOKING</span><i />
                <span>THANKS FOR WATCHING</span><i />
              </div>
            ))}
          </div>
        </div>
      </div>
      </section>
      <ViewportGate id="about" rootMargin="400px" minHeight="100vh">
        <AboutAtrium />
      </ViewportGate>
      <ViewportGate id="work" rootMargin="400px" minHeight="100vh">
        <WorkSection />
      </ViewportGate>
      <ViewportGate id="contact" rootMargin="600px" minHeight="320svh">
        <ContactRoom />
      </ViewportGate>
      <dialog className={styles.dialog} ref={dialog} onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current.close();
      }}>
        <div className={styles.dialogHeading}>
          <h2>{panel || "Info"}</h2>
          <button className="cursor-target" type="button" aria-label="Tutup" onClick={() => dialog.current.close()}>×</button>
        </div>
        <p>{panel === "GitHub" || panel === "LinkedIn" ? "Tautan profil belum diisi." : "Bagian ini belum diisi."}</p>
      </dialog>
    </main>
  );
}
