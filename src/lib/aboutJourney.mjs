import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import { floorHeight } from "./aboutGeometry.mjs";
import { CENTERPIECE } from "./statueList.mjs";

export const ABOUT_LEG_COUNT = 7;
// Scroll length of each leg, in scroll segments. The last leg (the orbit round the centrepiece and
// the walk back) is a long path, so it gets more scroll to keep the camera at a calm pace.
const LEG_WEIGHTS = [1, 1, 1, 1, 1, 1, 2.4];
const LEG_STARTS = LEG_WEIGHTS.reduce((starts, weight) => [...starts, starts.at(-1) + weight], [0]);
// Reserve half a segment after the return so the next section cannot enter mid-flight.
export const ABOUT_SCROLL_SEGMENTS = LEG_STARTS.at(-1) + 0.5;

// Scroll progress (0–1) at which the camera rests on stop `stop` (0 = profile, 7 = back at profile).
export function stopToScroll(stop) {
  return LEG_STARTS[MathUtils.clamp(stop, 0, ABOUT_LEG_COUNT)] / ABOUT_SCROLL_SEGMENTS;
}

export function createAboutJourney(target, designTarget, galleryTargets = []) {
  const journey = {
    camera: new CatmullRomCurve3([
      new Vector3(0, 0, 0), new Vector3(3, 0.25, -1.2),
      new Vector3(8, 0.65, -4), new Vector3(13.2, 1.05, -7.4),
      new Vector3(16, 1.05, -9),
    ]),
    look: new CatmullRomCurve3([
      new Vector3(0, 0, -12), new Vector3(3, 0.3, -14),
      new Vector3(7, 0.8, -16), target.clone(), target.clone(),
    ]),
    design: {
      camera: new CatmullRomCurve3([
        new Vector3(16, 1.05, -9), new Vector3(19, 1.3, -11.5),
        new Vector3(22.5, 1.7, -14), new Vector3(23, 1.8, -17),
      ]),
      look: new CatmullRomCurve3([
        target.clone(), new Vector3(12, 1.4, -20), designTarget.clone(), designTarget.clone(),
      ]),
    },
  };
  journey.gallery = galleryTargets.map((target, i) => {
    const previous = i === 0 ? new Vector3(23, 1.8, -17) : new Vector3(galleryTargets[i - 1].x + 1.8, galleryTargets[i - 1].y, galleryTargets[i - 1].z + 9.4);
    const destination = new Vector3(target.x + 1.8, target.y, target.z + 9.4);
    return {
      camera: new CatmullRomCurve3(i === 0
        ? [previous, new Vector3(20, 2, -19), new Vector3(14, 2.2, -20), destination]
        : [previous, previous.clone().lerp(destination, 0.5), destination]),
      look: new CatmullRomCurve3([i === 0 ? designTarget.clone() : galleryTargets[i - 1].clone(), target.clone(), target.clone()]),
    };
  });
  const last = journey.gallery.at(-1) ?? journey.design;
  // The way back circles the hall's centrepiece: south of it (between it and the panels), round its
  // east side, then out past the right end of the profile wall and back along the opening walk. Eye height follows the
  // sloped floor; the gaze stays on the sculpture until the wall comes back into view.
  const [cx, cz] = CENTERPIECE.slot;
  const eye = (x, z, lift = 2.6) => new Vector3(x, floorHeight(-z) + lift, z);
  const centre = new Vector3(cx, floorHeight(-cz) + 2.3, cz);
  journey.return = {
    camera: new CatmullRomCurve3([
      last.camera.getPoint(1),
      eye(cx - 8, cz - 2.4), eye(cx - 4.2, cz - 7.2), eye(cx + 1.8, cz - 7.8),
      eye(cx + 7.4, cz - 3.4), eye(cx + 8.4, cz + 3.4, 2.2),
      // Out past the wall's right end, then back along the opening walk to the start.
      new Vector3(11, 1.0, -8.2), new Vector3(8, 0.65, -4), new Vector3(3, 0.25, -1.2),
      journey.camera.getPoint(0),
    ]),
    look: new CatmullRomCurve3([
      last.look.getPoint(1),
      centre, centre, centre, centre, centre, centre,
      centre.clone().lerp(new Vector3(7, 0.8, -16), 0.5),
      new Vector3(7, 0.8, -16), new Vector3(3, 0.3, -14),
      journey.look.getPoint(0),
    ]),
  };
  return journey;
}

export function scrollToTravel(scroll, reducedMotion = false) {
  const position = MathUtils.clamp(scroll * ABOUT_SCROLL_SEGMENTS, 0, LEG_STARTS.at(-1));
  let leg = 0;
  while (leg < ABOUT_LEG_COUNT - 1 && position >= LEG_STARTS[leg + 1]) leg++;
  const local = MathUtils.clamp((position - LEG_STARTS[leg]) / LEG_WEIGHTS[leg], 0, 1);
  if (reducedMotion) return leg + Math.round(local);
  // Short legs hold at each stop; the long orbit leg eases only at its ends so the circle stays steady.
  return leg + (LEG_WEIGHTS[leg] > 1 ? MathUtils.smoothstep(local, 0.05, 0.95) : MathUtils.smoothstep(local, 0.16, 0.84));
}
