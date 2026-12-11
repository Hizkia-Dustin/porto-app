import { STATUES } from "./statueList.mjs";

// Every third-party asset the site ships, for the credits roll and the Contact room's keyboard nav.
// Models: [title, author, href, license].
export const MODEL_CREDITS = [
  ["Stylized Workplace", "SantyFrow", "https://sketchfab.com/3d-models/stylized-workplace-0860a86d4d644b2184e301bab28b5267", "CC BY 4.0"],
  ["Retro computer", "Urpo", "https://sketchfab.com/3d-models/retro-computer-f844c0357d284fd8baa1435e9ff31bb2", "CC BY 4.0"],
  ["Redmi Note 11", "fawnswing", "https://sketchfab.com/3d-models/handphone-xiaomi-redmi-note-11-3d-model-c5ff287b263149b9a5a624664a811980", "CC BY 4.0"],
  // Museum statues (decimated and re-coloured for the About room).
  ...STATUES.map(({ title, author, href, license }) => [title, author, href, license]),
];

// Background music: [title, artist, href, license]. Only filled-in rows are shown; the two themes
// play /audio/bgm-dark.mp3 and /audio/bgm-light.mp3. Never guess a title or an artist here.
export const MUSIC_CREDITS = [];

// Tools the site is actually built with: [name, role]. Matches package.json and the blender/ scene.
export const STACK_CREDITS = [
  ["Next.js", "Framework"],
  ["React", "Interface"],
  ["Three.js", "3D rendering"],
  ["GSAP", "Motion & ScrollTrigger"],
  ["Lenis", "Smooth scroll"],
  ["Tailwind CSS", "Styling"],
  ["Blender", "Contact room scene"],
  ["Figma", "Design"],
  ["Vercel", "Hosting"],
];
