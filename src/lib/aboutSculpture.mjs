  import { BoxGeometry, Group, Mesh } from "three";
import { floorHeight } from "./aboutGeometry.mjs";

export function addArchiveFurniture(scene, obscura, paletteOrInk, accentOrShadow, maybeShadow) {
  const isPaletteObj = paletteOrInk && !paletteOrInk.isMaterial;
  const palette = isPaletteObj ? paletteOrInk : {
    dark: paletteOrInk,
    shade: paletteOrInk,
    metal: paletteOrInk,
    accent: accentOrShadow,
    screen: paletteOrInk,
  };
  const contactShadow = isPaletteObj ? accentOrShadow : maybeShadow;
  const { dark, shade = dark, metal = dark, accent, screen = dark } = palette;

  function slab(parent, dimensions, position, surface) {
    const piece = new Mesh(new BoxGeometry(...dimensions), surface);
    piece.position.set(...position);
    parent.add(piece);
  }

  const bench = new Group();
  const bx = obscura.x + 4.35;
  const bz = obscura.z + 2.05;
  bench.position.set(bx, floorHeight(-bz), bz);
  bench.rotation.y = -0.31;
  const seatBottom = 0.66;
  // Modern gallery bench: dark architectural seat, subtle red reveal shadow line, metal legs
  slab(bench, [3.25, 0.14, 0.78], [0, seatBottom + 0.07, 0], dark);
  slab(bench, [3.10, 0.02, 0.70], [0, seatBottom - 0.01, 0], accent);
  for (const legX of [-1.18, 1.18]) {
    const footZ = bz - legX * Math.sin(bench.rotation.y);
    const footY = floorHeight(-footZ) - bench.position.y - 0.035;
    slab(bench, [0.13, seatBottom - footY, 0.62], [legX, (seatBottom + footY) / 2, 0], metal);
  }
  scene.add(bench);
  contactShadow(bx, bz, 4.05, 1.65, bench.rotation.y);
}
