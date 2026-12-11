// Scanned sculptures, decimated to ~28k triangles each and stripped of texture: the museum
// re-inks them in its own oxblood + red palette with the floor's tile grid drawn across them.
// `height` is the statue's height in metres, `plinth` the base it stands on, `yaw` turns its face
// to +Z (the way the camera looks at it).
export const STATUES = [
  {
    id: "mercury", height: 3.05, plinth: 0.62, yaw: 0,
    title: "Mercury about to kill Argos", author: "Virtual Museums of Małopolska", license: "CC0 1.0",
    href: "https://sketchfab.com/3d-models/mercury-about-to-kill-argos-by-b-thorvaldsen-bdcd0813bf54467fb879ee1681a3a6d3",
  },
  {
    id: "ruler", height: 3.25, plinth: 0.48, yaw: 0,
    title: "102040 MNPM Terme Ruler", author: "Ancient World 3D", license: "CC BY-NC-SA 4.0",
    href: "https://sketchfab.com/3d-models/102040-mnpm-terme-ruler-91e4a821c997459ba62b650c0f47c59f",
  },
  {
    id: "benk", height: 2.75, plinth: 0.26, yaw: 0,
    title: "Ehrengrab Johannes Benk", author: "noe-3d.at", license: "CC0 1.0",
    href: "https://sketchfab.com/3d-models/ehrengrab-johannes-benk-d33712df3716461bba26a589711b8ec5",
  },
  {
    id: "cesar", height: 1.45, plinth: 1.1, yaw: 0,
    title: "César - Louvre Museum", author: "Benjamin Bardou", license: "CC BY 4.0",
    href: "https://sketchfab.com/3d-models/cesar-louvre-museum-30f43907f7814582b5dacbbadbabbe6d",
  },
];

// The centrepiece: a fountain group without water, raised in the middle of the great hall (behind
// the profile wall, so the hall reveals it). Fixed spot; it faces the south side of the return walk,
// where the camera looks straight at it; the return walk circles it (aboutJourney). Licence to confirm before crediting.
export const CENTERPIECE = {
  id: "fountain", height: 4.3, plinth: 0.24, yaw: 0, upAxis: "z",
  slot: [-1, -17, 0.8, -24.8],
  title: "Tritonen- und Najadenbrunnen",
};
