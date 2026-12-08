"use client";

import { useEffect } from "react";
import { initSoundLifecycle, toggleSound, useSound } from "../lib/sound";
import styles from "./SoundToggle.module.css";

export default function SoundToggle() {
  const enabled = useSound();

  useEffect(() => initSoundLifecycle(), []);

  return (
    <button
      type="button"
      className={`${styles.button} cursor-target`}
      data-on={enabled ? "true" : "false"}
      data-sfx="custom"
      data-cursor-label={enabled ? "MUTE" : "AUDIO"}
      aria-label="Musik latar dan efek suara"
      aria-pressed={enabled}
      title={enabled ? "Matikan musik & efek suara" : "Aktifkan musik & efek suara"}
      onClick={toggleSound}
    >
      <span className={styles.bars} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className={styles.label}>{enabled ? "ON" : "OFF"}</span>
    </button>
  );
}
