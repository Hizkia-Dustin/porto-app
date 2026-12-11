"use client";

import { useSyncExternalStore } from "react";
import { getTheme, subscribeTheme } from "./theme";

const BGM_SOURCES = {
  dark: "/audio/bgm-dark.mp3",
  light: "/audio/bgm-light.mp3",
};

const BGM_VOLUME = {
  dark: 0.22,
  light: 0.2,
};

const SFX_CONFIG = {
  "ui-hover": { src: "/audio/ui-hover.mp3", volume: 0.16, throttle: 75, jitter: 0.04 },
  "ui-click": { src: "/audio/ui-click.mp3", volume: 0.28, throttle: 40, jitter: 0.03 },
  "theme-toggle": { src: "/audio/theme-toggle.mp3", volume: 0.36, throttle: 120 },
  "topo-pulse": { src: "/audio/topo-pulse.mp3", volume: 0.3, throttle: 90, jitter: 0.06 },
  "zoom-whoosh": { src: "/audio/zoom-whoosh.mp3", volume: 0.34, throttle: 140 },
  "card-grab": { src: "/audio/card-grab.mp3", volume: 0.38, throttle: 90, maxDuration: 0.78, fadeOut: 0.32 },
  "card-throw": { src: "/audio/card-throw.mp3", volume: 0.36, throttle: 90 },
  "lamp-switch": { src: "/audio/lamp-switch.mp3", volume: 0.42, throttle: 100 },
  "crt-beep": { src: "/audio/crt-beep.mp3", volume: 0.34, throttle: 120 },
  "envelope-open": { src: "/audio/envelope-open.mp3", volume: 0.42, throttle: 140 },
  "phone-buzz": { src: "/audio/phone-buzz.mp3", volume: 0.3, throttle: 320 },
};

let enabled = false;
let audioCtx = null;
const listeners = new Set();
const buffers = new Map();
const loading = new Map();
const lastPlayed = new Map();
const bgmTracks = { dark: null, light: null };
const fadeFrames = new Map();
let activeBgmKey = null;
let initialized = false;
let themeUnsub = null;
// Sound is on by default; a visitor who mutes it keeps it muted on later visits.
const SOUND_PREF_KEY = "hz-sound";

function readSoundPref() {
  try { return localStorage.getItem(SOUND_PREF_KEY) !== "off"; } catch { return true; }
}

function writeSoundPref(on) {
  try { localStorage.setItem(SOUND_PREF_KEY, on ? "on" : "off"); } catch { /* private mode */ }
}

function notify() {
  listeners.forEach((fn) => fn());
}

function ensureContext() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function ensureBgm(key) {
  if (typeof window === "undefined") return null;
  if (!bgmTracks[key]) {
    const audio = new Audio(BGM_SOURCES[key]);
    audio.loop = true;
    audio.preload = "none";
    audio.volume = 0;
    bgmTracks[key] = audio;
  }
  return bgmTracks[key];
}

function fadeAudio(key, audio, targetVolume, durationMs, pauseWhenSilent = false) {
  if (!audio) return;
  const existing = fadeFrames.get(key);
  if (existing) cancelAnimationFrame(existing);

  const startVolume = audio.volume;
  const startTime = performance.now();

  if (durationMs <= 0) {
    audio.volume = Math.max(0, Math.min(1, targetVolume));
    if (pauseWhenSilent && targetVolume <= 0.001) audio.pause();
    fadeFrames.delete(key);
    return;
  }

  const tick = (now) => {
    const t = Math.min(1, (now - startTime) / durationMs);
    const eased = t * (2 - t);
    audio.volume = Math.max(0, Math.min(1, startVolume + (targetVolume - startVolume) * eased));
    if (t < 1) {
      fadeFrames.set(key, requestAnimationFrame(tick));
    } else {
      fadeFrames.delete(key);
      if (pauseWhenSilent && targetVolume <= 0.001) audio.pause();
    }
  };
  fadeFrames.set(key, requestAnimationFrame(tick));
}

function syncBgm({ crossfade = false } = {}) {
  if (typeof window === "undefined") return;
  const theme = getTheme();

  if (!enabled || document.hidden) {
    Object.entries(bgmTracks).forEach(([key, track]) => {
      if (track && !track.paused) fadeAudio(key, track, 0, 320, true);
    });
    return;
  }

  const next = ensureBgm(theme);
  const otherKey = theme === "light" ? "dark" : "light";
  const other = bgmTracks[otherKey];
  activeBgmKey = theme;

  if (other && !other.paused) {
    fadeAudio(otherKey, other, 0, crossfade ? 850 : 320, true);
  }
  if (next) {
    const playPromise = next.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
    fadeAudio(theme, next, BGM_VOLUME[theme], crossfade ? 900 : 700, false);
  }
}

async function loadSfxBuffer(name) {
  if (buffers.has(name)) return buffers.get(name);
  if (loading.has(name)) return loading.get(name);
  const cfg = SFX_CONFIG[name];
  const ctx = ensureContext();
  if (!cfg || !ctx) return null;

  const task = fetch(cfg.src)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((arr) => ctx.decodeAudioData(arr))
    .then((decoded) => {
      buffers.set(name, decoded);
      loading.delete(name);
      return decoded;
    })
    .catch(() => {
      loading.delete(name);
      return null;
    });

  loading.set(name, task);
  return task;
}

function preloadAllSfx() {
  Object.keys(SFX_CONFIG).forEach((name) => {
    void loadSfxBuffer(name);
  });
}

function playDecoded(name, buffer, options = {}) {
  const ctx = ensureContext();
  const cfg = SFX_CONFIG[name];
  if (!ctx || !cfg || !buffer || !enabled) return;

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const jitter = cfg.jitter ? (Math.random() * 2 - 1) * cfg.jitter : 0;
  source.playbackRate.value = Math.max(0.5, Math.min(2, (options.rate ?? 1) + jitter));

  const gain = ctx.createGain();
  const peak = Math.max(0, Math.min(1, (options.volume ?? cfg.volume)));
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(peak, now);

  source.connect(gain);
  gain.connect(ctx.destination);

  if (cfg.maxDuration && buffer.duration > cfg.maxDuration) {
    const fadeWindow = Math.min(cfg.fadeOut ?? 0.2, cfg.maxDuration * 0.5);
    gain.gain.setValueAtTime(peak, now + cfg.maxDuration - fadeWindow);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + cfg.maxDuration);
    source.start(now);
    source.stop(now + cfg.maxDuration + 0.02);
  } else {
    source.start(now);
  }
}

export function playSfx(name, options = {}) {
  if (!enabled || typeof window === "undefined") return;
  const cfg = SFX_CONFIG[name];
  if (!cfg) return;

  const now = performance.now();
  const prev = lastPlayed.get(name) ?? 0;
  if (cfg.throttle && now - prev < cfg.throttle) return;
  lastPlayed.set(name, now);

  const cached = buffers.get(name);
  if (cached) {
    playDecoded(name, cached, options);
  } else {
    void loadSfxBuffer(name).then((buf) => {
      if (buf && enabled) playDecoded(name, buf, options);
    });
  }
}

export function isSoundEnabled() {
  return enabled;
}

export function setSoundEnabled(next) {
  const target = Boolean(next);
  if (target === enabled) return;
  enabled = target;
  writeSoundPref(enabled);
  if (enabled) {
    ensureContext();
    preloadAllSfx();
    syncBgm({ crossfade: false });
    playSfx("ui-click");
  } else {
    syncBgm({ crossfade: false });
  }
  notify();
}

export function toggleSound() {
  setSoundEnabled(!enabled);
}

export function initSoundLifecycle() {
  if (typeof window === "undefined" || initialized) return () => {};
  initialized = true;

  // Autoplay: try the music straight away. Browsers block sound until the first click, tap or key,
  // so if this play() is refused the first such gesture starts it (wheel and scroll do not count).
  let unlock = () => {};
  if (readSoundPref()) {
    enabled = true;
    notify();
    syncBgm({ crossfade: false });
    const gestures = ["pointerdown", "keydown", "touchend"];
    unlock = () => {
      gestures.forEach((type) => window.removeEventListener(type, onGesture, true));
    };
    const onGesture = () => {
      unlock();
      if (!enabled) return;
      ensureContext();
      preloadAllSfx();
      syncBgm({ crossfade: false });
    };
    gestures.forEach((type) => window.addEventListener(type, onGesture, { capture: true, passive: true }));
  }

  themeUnsub = subscribeTheme(() => {
    if (enabled && activeBgmKey !== getTheme()) {
      syncBgm({ crossfade: true });
    }
  });

  const onVisibility = () => {
    syncBgm({ crossfade: false });
  };

  let lastHoverTarget = null;
  const interactiveSelector = "a, button, [role='button'], .cursor-target";

  const onPointerOver = (event) => {
    if (!enabled) return;
    const target = event.target instanceof Element ? event.target.closest(interactiveSelector) : null;
    if (!target || target === lastHoverTarget) return;
    lastHoverTarget = target;
    if (target.dataset.sfx === "none" || target.dataset.sfx === "custom") return;
    playSfx("ui-hover");
  };

  const onPointerOut = (event) => {
    if (!lastHoverTarget) return;
    const related = event.relatedTarget instanceof Element ? event.relatedTarget.closest(interactiveSelector) : null;
    if (related !== lastHoverTarget) lastHoverTarget = null;
  };

  const onClick = (event) => {
    if (!enabled) return;
    const target = event.target instanceof Element ? event.target.closest("a, button, [role='button']") : null;
    if (!target || target.dataset.sfx === "none" || target.dataset.sfx === "custom") return;
    playSfx("ui-click");
  };

  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("pointerover", onPointerOver, { passive: true });
  document.addEventListener("pointerout", onPointerOut, { passive: true });
  document.addEventListener("click", onClick, { passive: true });

  return () => {
    initialized = false;
    unlock();
    themeUnsub?.();
    themeUnsub = null;
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("pointerover", onPointerOver);
    document.removeEventListener("pointerout", onPointerOut);
    document.removeEventListener("click", onClick);
  };
}

function subscribeSound(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

const serverSound = () => false;
export function useSound() {
  return useSyncExternalStore(subscribeSound, isSoundEnabled, serverSound);
}
