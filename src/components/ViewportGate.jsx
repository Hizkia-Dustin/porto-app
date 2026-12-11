"use client";

import { useEffect, useRef, useState } from "react";

// The page loader fires this once every asset is fetched, so the 3D sections mount (and compile)
// behind the loader instead of on the visitor's first scroll.
export const MOUNT_SECTIONS_EVENT = "hz:mount-sections";

/**
 * Defers mounting of heavy below-the-fold 3D experiences until:
 * 1. The user is already at this section (e.g. page refreshed while scrolled down, or direct #hash anchor), OR
 * 2. The user initiates a scroll towards the section, OR
 * 3. An idle callback fires (so the initial hero & page loader run at silky smooth 60fps without CPU contention).
 */
export default function ViewportGate({
  children,
  rootMargin = "400px",
  minHeight = "100vh",
  id,
}) {
  const containerRef = useRef(null);
  // Always start unmounted so server and client markup match; the effect decides on the client.
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    if (shouldRender) return;
    if ((id && window.location.hash === `#${id}`) || window.scrollY > 150) {
      const frame = requestAnimationFrame(() => setShouldRender(true));
      return () => cancelAnimationFrame(frame);
    }

    let disposed = false;
    let observer = null;
    let idleHandle = null;
    let timerHandle = null;

    const mount = () => {
      if (disposed) return;
      setShouldRender(true);
      cleanup();
    };

    // Drop the "wait for intent" triggers without disposing the gate itself.
    const stopWaiting = () => {
      if (idleHandle && typeof cancelIdleCallback === "function") {
        cancelIdleCallback(idleHandle);
      }
      if (timerHandle) {
        clearTimeout(timerHandle);
      }
      window.removeEventListener("scroll", onFirstUserIntent);
      window.removeEventListener("wheel", onFirstUserIntent);
      window.removeEventListener("touchmove", onFirstUserIntent);
      window.removeEventListener(MOUNT_SECTIONS_EVENT, mount);
    };

    const cleanup = () => {
      disposed = true;
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      stopWaiting();
    };

    const startObserver = () => {
      const node = containerRef.current;
      if (!node || disposed || observer) return;
      observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          mount();
        }
      }, { rootMargin });
      observer.observe(node);
    };

    // Previously this called cleanup(), which marked the gate disposed so the observer never started.
    const onFirstUserIntent = () => {
      stopWaiting();
      startObserver();
    };

    // If user is already near, observe immediately
    if (window.scrollY > 50 || (id && window.location.hash === `#${id}`)) {
      startObserver();
      return cleanup;
    }

    window.addEventListener(MOUNT_SECTIONS_EVENT, mount, { once: true });
    if (window.__hzSectionsRequested) {
      mount();
      return cleanup;
    }

    // Otherwise, wait for user intent (scroll/wheel/touch) so initial refresh & loader are 100% lag-free
    window.addEventListener("scroll", onFirstUserIntent, { passive: true, once: true });
    window.addEventListener("wheel", onFirstUserIntent, { passive: true, once: true });
    window.addEventListener("touchmove", onFirstUserIntent, { passive: true, once: true });

    // Background idle fallback: if user stays on hero, mount during idle after 2.5s
    if (typeof requestIdleCallback === "function") {
      idleHandle = requestIdleCallback(onFirstUserIntent, { timeout: 2500 });
    } else {
      timerHandle = setTimeout(onFirstUserIntent, 2500);
    }

    return cleanup;
  }, [shouldRender, rootMargin, id]);

  return (
    <div ref={containerRef} style={shouldRender ? undefined : { minHeight }}>
      {shouldRender ? children : null}
    </div>
  );
}
