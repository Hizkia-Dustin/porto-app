import { BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { floorHeight } from "./aboutGeometry.mjs";
import { CENTERPIECE, STATUES } from "./statueList.mjs";
import { getTheme, subscribeTheme } from "./theme";

export { STATUES };

const DIR = "/models/statues";
const VERSION = 1;

// One spot per museum stop, framed inside that stop's camera view beside its panel or totem
// (never in front of the text, never on the walking line). Each visit draws four stops at random
// and deals the statues across them. [x, z, stop camera x, stop camera z]: statues face the camera.
const SLOTS = [
  [6.8, -13.6, 16, -9],         // Tech Stack totem, left
  [19.9, -27.2, 23, -17],       // Design Tools totem, right
  [7.6, -34.5, 13.8, -24.6],    // Obscura, left (the bench holds the right)
  [5.5, -30.5, 2.3, -20.6],     // Pameran & Hunting, right, level with the panel
  [-5, -34.5, -8.2, -24.6],     // Event & Komunitas, right, level with the panel
  [-14, -27.5, -17.2, -17.6],   // Let's Connect, right, level with the panel
]

function toFloat(attribute) {
  if (attribute.array instanceof Float32Array && !attribute.normalized) return attribute;
  const out = new Float32Array(attribute.count * attribute.itemSize);
  for (let i = 0; i < attribute.count; i++) {
    for (let k = 0; k < attribute.itemSize; k++) out[i * attribute.itemSize + k] = attribute.getComponent(i, k);
  }
  return new BufferAttribute(out, attribute.itemSize);
}

// One upright geometry per statue: feet at y = 0, centred on x/z, scaled to `height`.
function bake(root, height, upAxis = "y") {
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse(object => {
    if (!object.isMesh) return;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", toFloat(object.geometry.getAttribute("position")));
    const normal = object.geometry.getAttribute("normal");
    if (normal) geometry.setAttribute("normal", toFloat(normal));
    if (object.geometry.index) geometry.setIndex(object.geometry.index.clone());
    geometry.applyMatrix4(object.matrixWorld);
    parts.push(geometry);
    object.geometry.dispose();
  });
  const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  if (parts.length > 1) parts.forEach(part => part.dispose());
  if (upAxis === "z") geometry.rotateX(-Math.PI / 2);
  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
  const scale = height / (max.y - min.y);
  geometry.scale(scale, scale, scale);
  geometry.computeBoundingBox();
  return geometry;
}

// Fetch and bake every statue. A statue that fails to load is skipped; the museum still opens.
export async function loadStatues() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const results = await Promise.allSettled([...STATUES, CENTERPIECE].map(async statue => {
    const gltf = await loader.loadAsync(`${DIR}/${statue.id}.glb?v=${VERSION}`);
    return { ...statue, geometry: bake(gltf.scene, statue.height, statue.upAxis) };
  }));
  return results.filter(result => result.status === "fulfilled").map(result => result.value);
}

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const jitter = amount => (Math.random() * 2 - 1) * amount;

export function placeStatues(scene, statues, { lighting, materials, groundedBlock, contactShadow, plinthSurface }) {
  if (!statues.length) return () => {};
  // Solid lit stone: the only physically lit meshes in the room, so these lights touch nothing else
  // (every other surface is unlit graphic colour). Warm gallery key from above-left, oxblood bounce
  // from the floor, and a red rim from behind that cuts each silhouette out of the dark room.
  const ambience = new HemisphereLight("#ffe3d6", "#3a0d14", 1.1);
  const key = new DirectionalLight("#fff0e4", 2.6);
  key.position.set(-6, 14, 10);
  const rim = new DirectionalLight("#ff2d5a", 3.2);
  rim.position.set(4, 6, -14);
  scene.add(ambience, key, rim);
  const statueLight = { value: 0 };
  const stone = new MeshStandardMaterial({ color: "#b59c96", roughness: 0.62, metalness: 0, side: DoubleSide });
  // The statues carry their own light-theme skin, so the room's re-ink pass leaves them alone.
  stone.userData.keepColor = true;
  lighting.illuminate(stone);
  // Futuristic tile skin: the floor's square grid wrapped over the stone triplanar-style (each face
  // takes the grid of the plane it faces, so joints stay hairline instead of smearing), lit as
  // faint red emissive joints. Fades with distance so far statues do not shimmer.
  const exhibitCompile = stone.onBeforeCompile;
  stone.onBeforeCompile = (shader, gl) => {
    exhibitCompile(shader, gl);
    shader.uniforms.statueLight = statueLight;
    shader.fragmentShader = `uniform float statueLight;
      float statueGrid(vec2 p) {
        vec2 cell = p / 0.24;
        vec2 width = max(fwidth(cell), vec2(1e-4));
        vec2 gap = abs(fract(cell - 0.5) - 0.5) / (width * 1.25);
        float joint = 1.0 - clamp(min(gap.x, gap.y), 0.0, 1.0);
        return joint * (1.0 - smoothstep(0.3, 0.65, max(width.x, width.y)));
      }
      ${shader.fragmentShader}`.replace("#include <opaque_fragment>", `
      vec3 worldNormal = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
      vec3 facing = pow(abs(worldNormal), vec3(6.0));
      facing /= facing.x + facing.y + facing.z;
      float tile = statueGrid(vExhibitWorld.zy) * facing.x + statueGrid(vExhibitWorld.xz) * facing.y + statueGrid(vExhibitWorld.xy) * facing.z;
      vec3 tileColor = mix(vec3(1.0, 0.176, 0.353), vec3(0.612, 0.067, 0.157), statueLight);
      outgoingLight = mix(outgoingLight, tileColor, tile * 0.6) + tileColor * tile * 0.3 * (1.0 - statueLight);
      #include <opaque_fragment>`);
  };
  stone.customProgramCacheKey = () => "statue-stone-tiles-v6";
  materials.add(stone);
  const PALETTE = {
    dark: { stone: new Color("#b59c96"), sky: new Color("#ffe3d6"), ground: new Color("#3a0d14"), ambience: 1.1, rim: 3.2 },
    light: { stone: new Color("#d8cfc6"), sky: new Color("#fff8f0"), ground: new Color("#a89a8c"), ambience: 1.5, rim: 1.6 },
  };
  const applyTheme = () => {
    const theme = getTheme() === "light" ? "light" : "dark";
    const look = PALETTE[theme];
    statueLight.value = theme === "light" ? 1 : 0;
    stone.color.copy(look.stone);
    ambience.color.copy(look.sky);
    ambience.groundColor.copy(look.ground);
    ambience.intensity = look.ambience;
    rim.color.set(theme === "light" ? "#9c1128" : "#ff2d5a");
    rim.intensity = look.rim;
  };
  applyTheme();
  const unsubscribe = subscribeTheme(applyTheme);
  const joint = new LineBasicMaterial({ color: "#ff2d5a", transparent: true, opacity: 0.32 });
  materials.add(joint);

  const slots = shuffle(SLOTS);
  const centerpiece = statues.find(statue => statue.slot);
  const hung = shuffle(statues.filter(statue => !statue.slot)).map((statue, i) => [statue, slots[i]]);
  if (centerpiece) hung.push([centerpiece, centerpiece.slot]);
  hung.forEach(([statue, [sx, sz, lookX, lookZ]]) => {
    const fixed = statue === centerpiece;
    const x = sx + (fixed ? 0 : jitter(0.25));
    const z = sz + (fixed ? 0 : jitter(0.25));
    const scale = fixed ? 1 : 0.92 + Math.random() * 0.16;
    const plinth = fixed ? statue.plinth : Math.max(0.18, statue.plinth + jitter(0.12));
    const facing = Math.atan2(lookX - x, lookZ - z);
    const { min, max } = statue.geometry.boundingBox;
    const footprint = Math.max(max.x - min.x, max.z - min.z) * scale;
    const side = Math.max(0.6, footprint + 0.12);
    // The plinth squares to the room; the statue turns on it toward the visitor.
    const baseRotation = Math.round(facing / (Math.PI / 2)) * (Math.PI / 2) + (fixed ? 0 : jitter(0.12));
    groundedBlock(side, plinth, side, x, z, baseRotation, plinthSurface);
    contactShadow(x, z, side * 1.9, side * 1.9, baseRotation);

    const figure = new Group();
    figure.name = `Statue: ${statue.title}`;
    figure.position.set(x, floorHeight(-z) + plinth, z);
    figure.rotation.y = facing + statue.yaw + (fixed ? 0 : jitter(0.35));
    figure.scale.setScalar(scale);
    figure.add(new Mesh(statue.geometry, stone));
    scene.add(figure);

    // A 3 × 3 pad of floor tiles under each plinth, drawn in the room's red hairline.
    const pad = side * (fixed ? 1.4 : 1.75);
    const step = pad / 3;
    const points = [];
    const cos = Math.cos(baseRotation), sin = Math.sin(baseRotation);
    const at = (u, v) => {
      const wx = x + u * cos + v * sin;
      const wz = z + v * cos - u * sin;
      points.push(wx, floorHeight(-wz) + 0.008, wz);
    };
    for (let k = 0; k <= 3; k++) {
      const t = -pad / 2 + k * step;
      at(t, -pad / 2); at(t, pad / 2);
      at(-pad / 2, t); at(pad / 2, t);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
    scene.add(new LineSegments(geometry, joint));
  });
  return unsubscribe;
}
