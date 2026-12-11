// Scroll choreography for the contact room (three.js Y-up coordinates, metres).
// Blender (x, y, z) exports to three (x, z, -y). Values mirror blender/build_contact_room.py.

// Centre and facing of the retro computer's screen plane.
export const SCREEN_CENTER = [-0.3, 1.636, -0.066];
const SCREEN_NORMAL = [0, 0.1115, 0.9938];
// At this distance the screen's "WORK" matches the Work section's final frame 1:1.
const MATCH_DISTANCE = 0.235;
// Work shrinks to this scale while the contact stage fades in over it (see --work-handoff).
export const HANDOFF_SCALE = 0.82;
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
  rim: { pos: [3.0, 2.6, 3.0], target: [0.3, 1.4, -0.3], color: "#e8a593" },
};

// Inner faces of the room shell in room.glb (three.js coords): an L-shaped wall run, back wall, a
// diagonal corner and the right wall, over a floor clipped by that diagonal. Read from the mesh vertices.
const WALL_RUN = [[-1.8, -0.7], [1.44, -0.7], [3.02, 0.92], [3.02, 3.67]];
const FLOOR_Y = 0.136;
const CEIL_Y = 2.87;
const FLOOR_X = [-1.77, 3.02];
const FLOOR_Z = [-0.7, 3.64];
const INSET = 0.006; // lift lines off the surface so they never z-fight the wall

// The Work tunnel's tile grid, fitted to this room: square tiles on every wall and the floor,
// plus a heavier outline on the room's corners (the museum-case edge). Flat [x,y,z, x,y,z, ...] pairs.
export function roomTiles(step = 0.18) {
  const tiles = [];
  const edges = [];
  const seg = (out, a, b) => out.push(...a, ...b);

  // Walk the wall run, offset toward the room interior (left of the walking direction).
  const walls = [];
  for (let i = 0; i < WALL_RUN.length - 1; i++) {
    const [x0, z0] = WALL_RUN[i];
    const [x1, z1] = WALL_RUN[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const nx = -(z1 - z0) / len;
    const nz = (x1 - x0) / len;
    walls.push({ a: [x0 + nx * INSET, z0 + nz * INSET], b: [x1 + nx * INSET, z1 + nz * INSET], len });
  }
  const at = (w, t) => [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t];

  let walked = 0;
  for (const w of walls) {
    // Vertical joints keep their rhythm across corners.
    const first = Math.ceil(walked / step) * step - walked;
    for (let d = first; d < w.len - 0.01; d += step) {
      const [x, z] = at(w, d / w.len);
      seg(tiles, [x, FLOOR_Y, z], [x, CEIL_Y, z]);
    }
    for (let y = FLOOR_Y + step; y < CEIL_Y - 0.01; y += step) seg(tiles, [w.a[0], y, w.a[1]], [w.b[0], y, w.b[1]]);
    seg(edges, [w.a[0], FLOOR_Y, w.a[1]], [w.b[0], FLOOR_Y, w.b[1]]);
    seg(edges, [w.a[0], CEIL_Y - INSET, w.a[1]], [w.b[0], CEIL_Y - INSET, w.b[1]]);
    seg(edges, [w.b[0], FLOOR_Y, w.b[1]], [w.b[0], CEIL_Y, w.b[1]]);
    walked += w.len;
  }

  // Floor, clipped by the diagonal corner wall.
  const [[dx0, dz0], [dx1, dz1]] = [WALL_RUN[1], WALL_RUN[2]];
  const diagZ = (x) => (x <= dx0 ? FLOOR_Z[0] : dz0 + ((x - dx0) * (dz1 - dz0)) / (dx1 - dx0));
  const diagX = (z) => (z >= dz1 ? FLOOR_X[1] : dx0 + ((z - dz0) * (dx1 - dx0)) / (dz1 - dz0));
  for (let x = FLOOR_X[0] + step; x < FLOOR_X[1] - 0.01; x += step) seg(tiles, [x, FLOOR_Y, diagZ(x)], [x, FLOOR_Y, FLOOR_Z[1]]);
  for (let z = FLOOR_Z[0] + step; z < FLOOR_Z[1] - 0.01; z += step) seg(tiles, [FLOOR_X[0], FLOOR_Y, z], [diagX(z), FLOOR_Y, z]);
  return { tiles, edges };
}

// Off-camera window blinds: they only exist to cut the window light into stripes.
export const BLINDS = Array.from({ length: 14 }, (_, i) => [-2.4, 1.3 + i * 0.13, 1.0]);

export const HOLD_CLOSE = 0;
export const ZOOM_END = 0.8;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// Starts moving straight away (matching the hand-off's shrink rate) and settles softly into the room.
const smooth = (t) => 0.35 * t + 0.65 * t * t * (3 - 2 * t);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Pull-back is a constant-rate change in apparent size: distance grows exponentially, not linearly.
// Linear distance shrank the screen to half within the first few percent and read as a cut.
const DOLLY_RATIO = distance(WIDE.pos, WIDE.look) / distance(CLOSE.pos, CLOSE.look);
const dolly = (t) => (Math.pow(DOLLY_RATIO, t) - 1) / (DOLLY_RATIO - 1);

// Scroll progress at which the room stands fully revealed (zoom done, contact links live).
export const ROOM_REVEALED = ZOOM_END + 0.04;

// Page scroll position of the fully revealed room: the CONTACT link lands here, not on the screen.
// The room's scroll range runs from the section's top at the viewport top to its bottom at the bottom.
export function contactRoomScrollY(section) {
  const top = section.getBoundingClientRect().top + window.scrollY;
  if (section.dataset.status === "fallback") return top;
  return top + Math.max(0, section.offsetHeight - window.innerHeight) * ROOM_REVEALED;
}

export function sampleContactRoom(progress, reducedMotion = false) {
  const p = reducedMotion ? 1 : clamp01(progress);
  const zoom = smooth(clamp01((p - HOLD_CLOSE) / (ZOOM_END - HOLD_CLOSE)));
  const travel = dolly(zoom);
  // Lift the camera on an arc so the reveal reads as "stepping back", not a dolly.
  const pos = lerp3(CLOSE.pos, WIDE.pos, travel);
  pos[1] += Math.sin(travel * Math.PI) * 0.2;
  return {
    zoom,
    pos,
    look: lerp3(CLOSE.look, WIDE.look, travel),
    fov: lerp(36, 40, zoom),
    // Room lights warm up as the room is revealed; the screen glow carries the first frames.
    light: lerp(0.08, 1, smoother(clamp01((zoom - 0.12) / 0.6))),
    titleOpacity: clamp01((zoom - 0.8) / 0.2),
    screenTextOpacity: 1 - clamp01((zoom - 0.3) / 0.3),
    interactive: zoom > 0.97,
  };
}
