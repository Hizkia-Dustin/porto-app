// Scroll choreography for the contact room (three.js Y-up coordinates, metres).
// Blender (x, y, z) exports to three (x, z, -y). Values mirror blender/build_contact_room.py.

// Centre and facing of the retro computer's screen plane.
export const SCREEN_CENTER = [-0.3, 1.636, -0.066];
const SCREEN_NORMAL = [0, 0.1115, 0.9938];
// At this distance the screen's "WORK" matches the Work section's final frame 1:1.
const MATCH_DISTANCE = 0.235;
// Work shrinks to this scale while the contact stage fades in over it (see --work-handoff).
export const HANDOFF_SCALE = 0.96;
// Zoom-out starts where the hand-off ends; still close enough that the screen fills a 16:9 viewport.
const CLOSE_DISTANCE = MATCH_DISTANCE / HANDOFF_SCALE;

const CLOSE = {
  pos: SCREEN_CENTER.map((v, i) => v + SCREEN_NORMAL[i] * CLOSE_DISTANCE),
  look: SCREEN_CENTER,
};
const WIDE = { pos: [0.55, 2.15, 3.1], look: [0.25, 1.45, -0.05] };

// Camera during the cross-fade: h = 0 matches Work at full size, h = 1 lands on CLOSE.
export function handoffCamera(h) {
  const d = MATCH_DISTANCE / (1 - (1 - HANDOFF_SCALE) * h);
  return { pos: SCREEN_CENTER.map((v, i) => v + SCREEN_NORMAL[i] * d), look: SCREEN_CENTER };
}

// Close-ups used when a hotspot opens a panel.
export const FOCUS = {
  hit_phone: { pos: [0.38, 1.66, 0.52], look: [0.22, 1.26, 0.12] },
  hit_envelope: { pos: [0.84, 1.7, 0.44], look: [0.68, 1.3, 0.01] },
};

// Lights, mirrored from the Blender scene.
export const LIGHTS = {
  lamp: { pos: [-1.16, 1.74, 0.05], target: [-0.4, 1.25, 0.25], angle: 0.83, penumbra: 0.4, color: "#ffc78c" },
  // Aimed high so the blind stripes land on the wall instead of slicing across the desk.
  window: { pos: [-4.2, 3.0, 1.2], target: [0.4, 2.15, -0.65], angle: 0.22, penumbra: 0.45, color: "#ffb89a" },
  rim: { pos: [3.0, 2.6, 3.0], target: [0.3, 1.4, -0.3], color: "#ff4059" },
};

// Off-camera window blinds: they only exist to cut the window light into stripes.
export const BLINDS = Array.from({ length: 14 }, (_, i) => [-2.4, 1.3 + i * 0.13, 1.0]);

export const HOLD_CLOSE = 0.12;
export const ZOOM_END = 0.78;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function sampleContactRoom(progress, reducedMotion = false) {
  const p = reducedMotion ? 1 : clamp01(progress);
  const zoom = smoother(clamp01((p - HOLD_CLOSE) / (ZOOM_END - HOLD_CLOSE)));
  // Lift the camera on an arc so the reveal reads as "stepping back", not a dolly.
  const pos = lerp3(CLOSE.pos, WIDE.pos, zoom);
  pos[1] += Math.sin(zoom * Math.PI) * 0.2;
  return {
    zoom,
    pos,
    look: lerp3(CLOSE.look, WIDE.look, zoom),
    fov: lerp(36, 40, zoom),
    // Room lights warm up as the room is revealed; the screen glow carries the first frames.
    light: lerp(0.08, 1, smoother(clamp01((zoom - 0.12) / 0.6))),
    titleOpacity: clamp01((zoom - 0.8) / 0.2),
    screenTextOpacity: 1 - clamp01((zoom - 0.3) / 0.3),
    interactive: zoom > 0.97,
  };
}
