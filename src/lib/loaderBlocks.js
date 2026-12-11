// Physics for the page loader's monolith cards, ported from the Work tunnel (tunnelCards.js) to CSS 3D:
// the cards stream from the end of the corridor past the camera, tumbling; one can be grabbed, dragged
// (tilting with the pull) and thrown; it coasts and spins off, then glides back into the stream.
// Units are CSS px in the corridor (origin at the vanishing point, z toward the viewer).

const TAU = Math.PI * 2;
const MIN_Z = -2600;
const MAX_Z = 560; // past the eye (perspective 620): cards leave the frame before they get there
const SPEED = 0.07; // stream cycles per second
const damp = (from, to, lambda, dt) => from + (to - from) * (1 - Math.exp(-lambda * dt));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Shortest signed angle from a to b, so a card returning to the stream never spins the long way round.
const towards = (a, b) => a + ((((b - a) % TAU) + TAU + Math.PI) % TAU - Math.PI);

/**
 * @param {HTMLElement} root    the overlay (pointer events, viewport)
 * @param {HTMLElement[]} boxes one element per card, with data-x/-y (viewport fractions) and data-spin
 * @param {() => number} reveal  0..1 fade-in from the loading progress
 */
export function startLoaderBlocks(root, boxes, reveal) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const total = boxes.length;
  const cards = boxes.map((el, index) => {
    const [sx, sy, sz] = el.dataset.spin.split(",").map(Number);
    return {
      el, index, x: Number(el.dataset.x), y: Number(el.dataset.y), spin: [sx, sy, sz],
      mode: "free", pos: [0, 0, 0], rot: [0, 0, 0], vel: [0, 0, 0], spinVel: [0, 0, 0],
      target: [0, 0, 0], history: [], thrownFor: 0, opacity: 0,
    };
  });
  let grabbed = null;
  let frame = 0;
  let last = performance.now();
  const start = last;

  function path(card, time, width, height) {
    const cycle = (((time * SPEED + card.index / total) % 1) + 1) % 1;
    const z = MIN_Z + Math.pow(cycle, 1.22) * (MAX_Z - MIN_Z);
    const sway = 0.15 + cycle * 0.85;
    const [sx, sy, sz] = card.spin;
    const tumble = time * 0.95;
    return {
      pos: [
        card.x * width + Math.sin(time * 0.75 + card.index * 1.3) * 26 * sway,
        card.y * height + Math.cos(time * 0.85 + card.index * 1.5) * 20 * sway,
        z,
      ],
      rot: reduced ? [0.12, card.index % 2 ? -0.22 : 0.22, 0.05]
        : [card.index * 0.9 + sx * tumble, card.index * 1.2 + sy * tumble, card.index * 0.6 + sz * tumble],
      opacity: smoothstep(cycle, 0, 0.06) * (1 - smoothstep(cycle, 0.86, 0.97)),
    };
  }

  function draw(card) {
    const [x, y, z] = card.pos;
    const [rx, ry, rz] = card.rot;
    card.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(3)}rad) rotateY(${ry.toFixed(3)}rad) rotateZ(${rz.toFixed(3)}rad)`;
    card.el.style.opacity = (card.opacity * reveal()).toFixed(3);
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const time = reduced ? 0 : (now - start) / 1000;
    const width = window.innerWidth;
    const height = window.innerHeight;
    // Px per Work-tunnel unit: the hold plane there shows ~6.5 units of height.
    const unit = height / 6.5;

    for (const card of cards) {
      const free = path(card, time, width, height);
      if (card.mode === "free") {
        card.pos = free.pos;
        card.rot = free.rot;
        card.opacity = free.opacity;
      } else if (card.mode === "grab") {
        card.history.push([now, ...card.target]);
        while (card.history.length > 2 && now - card.history[0][0] > 100) card.history.shift();
        const prev = card.pos.slice();
        card.pos = card.pos.map((v, i) => damp(v, card.target[i], 16, dt));
        card.vel = card.pos.map((v, i) => (v - prev[i]) / Math.max(dt, 0.001) / unit);
        const tilt = [
          clamp(-card.vel[1] * 0.03, -0.42, 0.42) * -1,
          clamp(card.vel[0] * 0.03, -0.42, 0.42),
          clamp(-card.vel[0] * 0.012, -0.25, 0.25),
        ];
        card.rot = card.rot.map((v, i) => damp(v, towards(v, tilt[i]), 10, dt));
        card.opacity = 1;
      } else {
        // Thrown: coast with drag and spin, then glide back into the stream.
        card.thrownFor += dt;
        card.vel = card.vel.map(v => v * Math.exp(-2.2 * dt));
        card.spinVel = card.spinVel.map(v => v * Math.exp(-1.6 * dt));
        card.pos = card.pos.map((v, i) => v + card.vel[i] * unit * dt);
        card.rot = card.rot.map((v, i) => v + card.spinVel[i] * dt);
        const back = smoothstep(card.thrownFor, 0.55, 2.4);
        if (back > 0) {
          const k = 1 - Math.exp(-back * 6 * dt);
          card.pos = card.pos.map((v, i) => v + (free.pos[i] - v) * k);
          card.rot = card.rot.map((v, i) => v + (towards(v, free.rot[i]) - v) * k);
        }
        card.opacity = Math.max(free.opacity, 1 - card.thrownFor / 2.4);
        const gap = Math.hypot(...card.pos.map((v, i) => v - free.pos[i]));
        if (card.thrownFor > 2.4 && gap < 2) card.mode = "free";
      }
      draw(card);
    }
  }

  // The vanishing point (left 50%, top 46%) is the corridor's origin. The camera's idle drift moves the
  // corridor, so undo its translation: the held card then sits on the screen plane, under the pointer.
  const drift = root.querySelector("[data-drift]");
  const toCorridor = (event) => {
    const m = drift ? new DOMMatrixReadOnly(getComputedStyle(drift).transform) : new DOMMatrixReadOnly();
    return [event.clientX - window.innerWidth * 0.5 - m.m41, event.clientY - window.innerHeight * 0.46 - m.m42, -m.m43];
  };

  const onDown = (event) => {
    const el = event.target instanceof Element ? event.target.closest("[data-loader-card]") : null;
    const card = el && cards.find(c => c.el === el);
    if (!card || card.opacity * reveal() < 0.35) return;
    event.preventDefault();
    grabbed = card;
    card.mode = "grab";
    card.thrownFor = 0;
    card.vel = [0, 0, 0];
    card.history.length = 0;
    // Pulled out of the stream to the screen plane, at a comfortable size, however deep it was.
    card.target = toCorridor(event);
    card.el.dataset.held = "true";
    root.setPointerCapture?.(event.pointerId);
  };

  const onMove = (event) => {
    if (grabbed) grabbed.target = toCorridor(event);
  };

  const onUp = () => {
    if (!grabbed) return;
    const card = grabbed;
    grabbed = null;
    const unit = window.innerHeight / 6.5;
    const h = card.history;
    if (h.length >= 2) {
      const [t0, x0, y0, z0] = h[0];
      const [t1, x1, y1, z1] = h[h.length - 1];
      const span = Math.max((t1 - t0) / 1000, 1 / 60);
      card.vel = [(x1 - x0) / span / unit, (y1 - y0) / span / unit, (z1 - z0) / span / unit];
    }
    const speed = Math.hypot(...card.vel);
    if (speed > 22) card.vel = card.vel.map(v => v * 22 / speed);
    card.spinVel = [card.vel[1] * 0.6, card.vel[0] * 0.6, -card.vel[0] * 0.25];
    card.mode = "thrown";
    card.thrownFor = 0;
    delete card.el.dataset.held;
  };

  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onUp);
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onUp);
  };
}
