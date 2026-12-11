"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ZoomOut } from "lucide-react";
import HzArrow from "./HzArrow";
import { useLenis } from "lenis/react";
import ShuffleText from "./ShuffleText";
import { ABOUT_LEG_COUNT, createAboutJourney, scrollToTravel, stopToScroll } from "../lib/aboutJourney.mjs";
import { floorHeight as floorY, groundedBoxGeometry, floorShadowGeometry } from "../lib/aboutGeometry.mjs";
import { museumExhibits, roomStops } from "../lib/aboutExhibits.mjs";
import { softwareGpu } from "../lib/gpu.mjs";
import { createAboutParticles } from "../lib/aboutParticles.mjs";
import { createAboutLighting } from "../lib/aboutLighting.mjs";
import { addArchiveFurniture } from "../lib/aboutSculpture.mjs";
import { loadStatues, placeStatues } from "../lib/aboutStatues.mjs";
import { playSfx } from "../lib/sound";
import { bindSceneTheme } from "../lib/sceneTheme";
import styles from "./Portfolio.module.css";

const WIDTH = 1487;
const HEIGHT = 1058;
// Accent red for lines, type and highlights; the room itself is deep oxblood (see globals.css).
const RED = "#ff2d5a";
const INK = "#101413";
const ROOM = "#2a0a0f";
const ROOM_BG = "#120d0c";
const FOV = 42;
const HALF_HEIGHT = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

// Calibrate world-space planes against the selected architectural view.
function world(x, y, depth) {
  return new THREE.Vector3((x / WIDTH * 2 - 1) * HALF_HEIGHT * WIDTH / HEIGHT * depth, (1 - y / HEIGHT * 2) * HALF_HEIGHT * depth, -depth);
}

function projectPanel(element, corners, camera, width, height, panelWidth = 500, panelHeight = 620) {
  if (corners.some(point => point.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.1)) {
    element.style.visibility = "hidden";
    return;
  }
  element.style.visibility = "visible";
  const [p0, p1, p2, p3] = corners.map(point => {
    const p = point.clone().project(camera);
    return { x: (p.x + 1) * width / 2, y: (1 - p.y) * height / 2 };
  });
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / determinant;
  const h = (dx1 * sy - sx * dy1) / determinant;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  element.style.transform = `matrix3d(${a / panelWidth},${d / panelWidth},0,${g / panelWidth},${b / panelHeight},${e / panelHeight},0,${h / panelHeight},0,0,1,0,${p0.x},${p0.y},0,1)`;
}

export default function AboutAtrium() {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const copyRef = useRef(null);
  const interludeRef = useRef(null);
  const stackRef = useRef(null);
  const designRef = useRef(null);
  const galleryRefs = useRef([]);
  const [activeStop, setActiveStop] = useState(0);
  const [zoomedLeaf, setZoomedLeaf] = useState(null);
  const zoomedLeafRef = useRef(null);
  useEffect(() => { zoomedLeafRef.current = zoomedLeaf; }, [zoomedLeaf]);
  const wakeRef = useRef(null);
  const lenis = useLenis();

  // Zoomed into an exhibit: hold the scroll so the camera journey does not move underneath it.
  useEffect(() => {
    if (!zoomedLeaf || !lenis) return;
    lenis.stop();
    return () => lenis.start();
  }, [zoomedLeaf, lenis]);

  function handleZoomLeaf(target) {
    if (Boolean(target) !== Boolean(zoomedLeafRef.current) || (target && zoomedLeafRef.current && (target.exhibitIndex !== zoomedLeafRef.current.exhibitIndex || target.leafIndex !== zoomedLeafRef.current.leafIndex))) {
      playSfx("zoom-whoosh");
    }
    setZoomedLeaf(target);
    zoomedLeafRef.current = target;
    if (target) {
      navigateRoom(stopToScroll(target.exhibitIndex + 3));
    }
    if (wakeRef.current) wakeRef.current();
  }

  function navigateRoom(destination, exit = false) {
    const section = sectionRef.current;
    const top = window.scrollY + section.getBoundingClientRect().top;
    const targetY = exit
      ? top + section.offsetHeight
      : top + (section.offsetHeight - stageRef.current.clientHeight) * destination;
    if (lenis) {
      lenis.scrollTo(targetY, { duration: 1.2 });
    } else {
      window.scrollTo({
        top: targetY,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  }

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const copy = copyRef.current;
    const stack = stackRef.current;
    const design = designRef.current;
    let disposed = false;
    let cleanup = () => {};

    async function init() {
      // Statues download alongside the font; the scene waits for them before it reports ready.
      const statuesLoading = loadStatues().catch(() => []);
      const font = new FontFace("AtriumDisplay", "url(/fonts/Coluna.otf)");
      try { document.fonts.add(await font.load()); } catch { /* The system font remains usable if the asset fails. */ }
      if (disposed) { document.fonts.delete(font); return; }
      let renderer;
      try {
        if (softwareGpu()) throw new Error("software WebGL");
        renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, alpha: true, antialias: true });
      } catch {
        section.dataset.webgl = "unavailable";
        document.fonts.delete(font);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
      renderer.setClearColor(ROOM_BG, 1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV, WIDTH / HEIGHT, 0.1, 100);
      const materials = new Set();
      const textures = [];
      const lighting = createAboutLighting();
      scene.add(lighting.group);
      lighting.materials.forEach(value => materials.add(value));
      const particles = createAboutParticles();
      lighting.illuminate(particles.points.material, true);
      scene.add(particles.points);
      materials.add(particles.points.material);

      function material(color = ROOM, map = null) {
        const value = new THREE.MeshBasicMaterial({ color: map ? "#ffffff" : color, map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
        lighting.illuminate(value);
        materials.add(value);
        return value;
      }
      const red = material();
      const sideRed = material("#1e080b");
      const ceilingRed = material("#24090d");
      const ceilingRim = material("#1a0609");
      const ceilingReveal = material("#120507");
      const leftWallRed = material("#2e0b11");
      const rightWallRed = material("#330c13");
      const black = material(INK);
      const edge = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0.38 });
      materials.add(edge);

      // Soft contact shadows conform to the sloped floor without shadow-map cost.
      const shadowCanvas = document.createElement("canvas");
      shadowCanvas.width = shadowCanvas.height = 128;
      const shadowContext = shadowCanvas.getContext("2d");
      const shadowGradient = shadowContext.createRadialGradient(64, 64, 8, 64, 64, 64);
      shadowGradient.addColorStop(0, "rgba(16,20,19,0.6)");
      shadowGradient.addColorStop(0.45, "rgba(16,20,19,0.32)");
      shadowGradient.addColorStop(1, "rgba(16,20,19,0)");
      shadowContext.fillStyle = shadowGradient;
      shadowContext.fillRect(0, 0, 128, 128);
      const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
      textures.push(shadowTexture);
      const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      materials.add(shadowMaterial);
      function contactShadow(x, z, width, depth, rotation = 0) {
        const geometry = floorShadowGeometry(width, depth, x, z, rotation);
        const shadow = new THREE.Mesh(geometry, shadowMaterial);
        shadow.name = "Floor contact shadow";
        scene.add(shadow);
      }

      function path(points, parent = scene, lineMaterial = edge) {
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geometry, lineMaterial);
        parent.add(line);
        return line;
      }
      function face(coords, surface = red, parent = scene, outline = true) {
        const points = coords.map(p => (p instanceof THREE.Vector3 ? p.clone() : world(...p)));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap(p => p.toArray()), 3));
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
        geometry.setIndex([0, 1, 2, 0, 2, 3]);
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, surface);
        parent.add(mesh);
        if (outline) path([...points, points[0]], parent);
        return points;
      }
      const CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      const letterControllers = [];

      function lettering(finalText, coords, staggerDelay = 0) {
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 1024;
        const ctx = canvas.getContext("2d", { alpha: false });
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
        textures.push(texture);

        ctx.font = '800px "AtriumDisplay", sans-serif';
        const bounds = ctx.measureText(finalText);
        const glyphWidth = bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight;
        const glyphHeight = bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent;
        const scaleX = 494 / (glyphWidth || 1);
        const scaleY = 1022 / (glyphHeight || 1);

        function drawText(txt) {
          // Oxblood slab with cream letters: no large saturated red field.
          ctx.fillStyle = "#3a0d14";
          ctx.fillRect(0, 0, 512, 1024);
          ctx.font = '800px "AtriumDisplay", sans-serif';
          ctx.save();
          ctx.translate(9, 1);
          ctx.scale(scaleX, scaleY);
          ctx.fillStyle = "#d8c6bb"; // muted cream: legible without glare at this size
          ctx.fillText(txt, bounds.actualBoundingBoxLeft, bounds.actualBoundingBoxAscent);
          ctx.restore();
          texture.needsUpdate = true;
        }

        drawText(finalText);
        face(coords, material(ROOM, texture));

        const ctrl = {
          finalText,
          staggerDelay,
          elapsed: 0,
          duration: 0.45 + staggerDelay,
          active: true,
          lastScrambleTime: 0,
          start() {
            this.active = true;
            this.elapsed = 0;
            this.lastScrambleTime = 0;
          },
          update(timeNow, dt) {
            if (!this.active) return;
            this.elapsed += dt;
            if (this.elapsed < this.staggerDelay) return;
            if (this.elapsed >= this.duration) {
              this.active = false;
              drawText(this.finalText);
              return;
            }
            // Scramble update throttled to every 65ms for buttery-smooth 60fps rendering
            if (timeNow - this.lastScrambleTime > 65) {
              this.lastScrambleTime = timeNow;
              let scramble = "";
              for (let i = 0; i < this.finalText.length; i++) {
                scramble += CHARSET.charAt(Math.floor(Math.random() * CHARSET.length));
              }
              drawText(scramble);
            }
          }
        };

        letterControllers.push(ctrl);
        return ctrl;
      }

      const floorPoint = (x, z) => new THREE.Vector3(x, floorY(-z), z);
      const ceilingPoint = (x, z, height = 6.4) => new THREE.Vector3(x, height, z);
      function plane(points, surface = red) {
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        geometry.setIndex([0, 1, 2, 0, 2, 3]);
        const mesh = new THREE.Mesh(geometry, surface);
        scene.add(mesh);
        return mesh;
      }

      // The full room encloses the entire camera path, not just the initial view.
      plane([floorPoint(-25, 5), floorPoint(28, 5), floorPoint(28, -38), floorPoint(-25, -38)]);
      // Recessed ceiling: the dark reveal gives the entrance an actual depth edge.
      plane([ceilingPoint(-25, 5), ceilingPoint(28, 5), ceilingPoint(28, -5), ceilingPoint(-25, -5)], ceilingRim);
      plane([ceilingPoint(-25, -5), ceilingPoint(-20, -5), ceilingPoint(-20, -33), ceilingPoint(-25, -33)], ceilingRim);
      plane([ceilingPoint(23, -5), ceilingPoint(28, -5), ceilingPoint(28, -33), ceilingPoint(23, -33)], ceilingRim);
      plane([ceilingPoint(-25, -33), ceilingPoint(28, -33), ceilingPoint(28, -38), ceilingPoint(-25, -38)], ceilingRim);
      const ceilingInset = [ceilingPoint(-20, -5, 7), ceilingPoint(23, -5, 7), ceilingPoint(23, -33, 7), ceilingPoint(-20, -33, 7)];
      face(ceilingInset, ceilingRed);
      face([ceilingPoint(-20, -5), ceilingPoint(23, -5), ceilingInset[1], ceilingInset[0]], ceilingReveal);
      face([ceilingPoint(23, -5), ceilingPoint(23, -33), ceilingInset[2], ceilingInset[1]], ceilingReveal);
      face([ceilingPoint(23, -33), ceilingPoint(-20, -33), ceilingInset[3], ceilingInset[2]], ceilingReveal);
      face([ceilingPoint(-20, -33), ceilingPoint(-20, -5), ceilingInset[0], ceilingInset[3]], ceilingReveal);
      plane([ceilingPoint(-25, -38), ceilingPoint(28, -38), floorPoint(28, -38), floorPoint(-25, -38)], black);
      plane([ceilingPoint(28, -38), ceilingPoint(28, 5), floorPoint(28, 5), floorPoint(28, -38)], rightWallRed);
      plane([ceilingPoint(-25, 5), ceilingPoint(-25, -38), floorPoint(-25, -38), floorPoint(-25, 5)], leftWallRed);
      for (let x = -24; x <= 28; x += 2) {
        const line = path([floorPoint(x, 5), floorPoint(x, -38)]);
        line.position.y = 0.006;
      }
      for (let z = -37; z <= 5; z += 2) {
        const line = path([floorPoint(-25, z), floorPoint(28, z)]);
        line.position.y = 0.006;
      }
      for (let x = -17; x < 23; x += 3) {
        const line = path([ceilingPoint(x, -5, 7), ceilingPoint(x, -33, 7)]);
        line.position.y = -0.006;
      }
      for (let z = -29; z < -5; z += 6) {
        const line = path([ceilingPoint(-20, z, 7), ceilingPoint(23, z, 7)]);
        line.position.y = -0.006;
      }

      function groundedBlock(width, height, depth, x, z, rotation, surfaces = red) {
        const group = new THREE.Group();
        group.position.set(x, 0, z);
        group.rotation.y = rotation;
        const geometry = groundedBoxGeometry(width, height, depth, z, rotation);
        group.add(new THREE.Mesh(geometry, surfaces));
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edge));
        scene.add(group);
        return group;
      }

      function createTotem(x, z, rotation) {
        contactShadow(x + 0.2, z - 0.25, 6.8, 4.4, rotation);
        const exhibit = groundedBlock(4.3, 0.28, 2, x, z, rotation, black);
        const bottom = floorY(-z) + 0.28;
        const bodyGeometry = new THREE.BoxGeometry(3.9, 5.5, 1.4);
        bodyGeometry.translate(0, bottom + 2.75, 0);
        exhibit.add(new THREE.Mesh(bodyGeometry, [sideRed, sideRed, red, red, black, sideRed]));
        exhibit.add(new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeometry), edge));
        exhibit.updateMatrixWorld(true);
        return {
          target: new THREE.Vector3(x, bottom + 2.75, z),
          corners: [[-1.83, bottom + 5.37, 0.706], [1.83, bottom + 5.37, 0.706], [1.83, bottom + 0.13, 0.706], [-1.83, bottom + 0.13, 0.706]]
            .map(p => exhibit.localToWorld(new THREE.Vector3(...p))),
        };
      }
      const codeTotem = createTotem(9, -16, Math.PI / 12);
      const designTotem = createTotem(17, -25, Math.PI / 24);
      const figurePalette = {
        dark: material("#151817"),
        shade: material("#242b28"),
        skin: material("#ece7de"),
        hair: material("#101413"),
        screen: material("#f6f6f6"),
        metal: material("#303835"),
        accent: material(RED),
      };
      // People keep their own colours when the light theme re-inks the room.
      Object.values(figurePalette).forEach(m => { m.userData.keepColor = true; });
      addArchiveFurniture(scene, museumExhibits[0], figurePalette, contactShadow);
      const statues = await statuesLoading;
      if (disposed) {
        statues.forEach(statue => statue.geometry.dispose());
        renderer.dispose();
        document.fonts.delete(font);
        return;
      }
      const unbindStatues = placeStatues(scene, statues, { lighting, materials, textures, groundedBlock, contactShadow, plinthSurface: black });
      const stackCorners = codeTotem.corners;
      const plateCanvas = document.createElement("canvas");
      plateCanvas.width = plateCanvas.height = 4;
      const plateContext = plateCanvas.getContext("2d");
      plateContext.fillStyle = INK;
      plateContext.fillRect(0, 0, 4, 4);
      const plateTexture = new THREE.CanvasTexture(plateCanvas);
      plateTexture.colorSpace = THREE.SRGBColorSpace;
      textures.push(plateTexture);

      // Drawn without a background: the type sits on its own layer above a plain ink plate, so it can fade
      // out while the HTML panel (different line breaks) fades in, instead of both showing at once.
      function drawPoster(ctx, exhibit, exhibitIndex, leafIndex) {

        ctx.fillStyle = RED;
        ctx.font = '13px monospace';
        ctx.fillText(`${exhibit.eyebrow} / 0${leafIndex + 1}`, 28, 44);

        ctx.strokeStyle = "rgba(255, 45, 90, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(28, 56);
        ctx.lineTo(372, 56);
        ctx.stroke();

        function wrap(text, x, startY, maxWidth, lineHeight, maxLines = 5) {
          if (!text) return startY;
          const words = text.split(" ");
          let line = "";
          let y = startY;
          let count = 0;
          for (let n = 0; n < words.length; n++) {
            const test = line + words[n] + " ";
            const width = ctx.measureText(test).width;
            if (width > maxWidth && n > 0) {
              ctx.fillText(line.trim(), x, y);
              line = words[n] + " ";
              y += lineHeight;
              count++;
              if (count >= maxLines - 1 && n < words.length - 1) {
                let rest = line + words.slice(n + 1).join(" ");
                while (ctx.measureText(rest + "…").width > maxWidth && rest.length > 0) {
                  rest = rest.slice(0, -1).trim();
                }
                ctx.fillText(rest + "…", x, y);
                return y;
              }
            } else {
              line = test;
            }
          }
          ctx.fillText(line.trim(), x, y);
          return y;
        }

        if (leafIndex === 0) {
          ctx.fillStyle = RED;
          ctx.font = '130px "AtriumDisplay", sans-serif';
          ctx.fillText(String(exhibitIndex + 5).padStart(2, "0"), 28, 175);

          ctx.font = '44px "AtriumDisplay", sans-serif';
          ctx.fillText(exhibit.title, 28, 235, 344);

          ctx.font = '11px monospace';
          ctx.fillStyle = "rgba(255, 45, 90, 0.85)";
          ctx.fillText(exhibit.category || "PERSONAL ARCHIVE", 28, 265, 344);

          ctx.strokeStyle = "rgba(255, 45, 90, 0.35)";
          ctx.beginPath();
          ctx.moveTo(28, 282);
          ctx.lineTo(372, 282);
          ctx.stroke();

          ctx.fillStyle = RED;
          ctx.font = '400 18px "Times New Roman", serif';
          wrap(exhibit.overview, 28, 318, 344, 27, 7);
        } else {
          const row = exhibit.rows[leafIndex - 1];
          if (row) {
            ctx.fillStyle = RED;
            ctx.font = '48px "AtriumDisplay", sans-serif';
            ctx.fillText(`0${leafIndex}`, 28, 115);

            ctx.font = '11px monospace';
            ctx.fillStyle = "rgba(255, 45, 90, 0.85)";
            ctx.fillText(row.tag || row.role.toUpperCase(), 28, 138, 344);

            ctx.fillStyle = RED;
            ctx.font = '400 34px "Times New Roman", serif';
            const titleEndY = wrap(row.title, 28, 180, 344, 38, 2);

            ctx.strokeStyle = "rgba(255, 45, 90, 0.35)";
            ctx.beginPath();
            ctx.moveTo(28, titleEndY + 14);
            ctx.lineTo(372, titleEndY + 14);
            ctx.stroke();

            ctx.fillStyle = "rgba(255, 45, 90, 0.9)";
            ctx.font = '500 13px monospace';
            ctx.fillText(row.role, 28, titleEndY + 36, 344);

            ctx.fillStyle = RED;
            ctx.font = '400 17px "Times New Roman", serif';
            wrap(row.description, 28, titleEndY + 66, 344, 23, 7);

            if (row.href || row.handle) {
              ctx.strokeStyle = RED;
              ctx.strokeRect(28, 542, 344, 38);
              ctx.font = '12px monospace';
              ctx.fillText(`${row.handle || row.role} →`, 40, 566);
            }
          }
        }

        ctx.strokeStyle = "rgba(255, 45, 90, 0.35)";
        ctx.beginPath();
        ctx.moveTo(28, 600);
        ctx.lineTo(372, 600);
        ctx.stroke();

        ctx.font = '11px monospace';
        ctx.fillStyle = "rgba(255, 45, 90, 0.75)";
        ctx.fillText("HZ / PERSONAL ARCHIVE", 28, 622);
      }

      function createSlopedBoxGeometry(width, depth, getBottomY, getTopY) {
        const geom = new THREE.BoxGeometry(width, 1, depth);
        const pos = geom.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const u = (x + width / 2) / width;
          const bY = getBottomY(u);
          const tY = getTopY(u);
          pos.setY(i, pos.getY(i) < 0 ? bY : tY);
        }
        geom.computeVertexNormals();
        return geom;
      }

      // Three portrait leaves share hinged edges, like a folding exhibition screen.
      const gallery = museumExhibits.map(({ x, z, rotation, title, eyebrow }, exhibitIndex) => {
        const CLEARANCE = 0.12;
        const RAIL_HEIGHT = 0.08;
        const TOTAL_HEIGHT = 4.85;
        const folds = [-0.28, 0.28, -0.28];

        // 1. Calculate 4 joint positions along the folding screen (Joint 0, 1, 2, 3)
        let curLocalX = -3.17, curLocalZ = -0.3;
        const localJoints = [{ x: curLocalX, z: curLocalZ }];
        for (let f = 0; f < 3; f++) {
          curLocalX += 2.2 * Math.cos(folds[f]);
          curLocalZ -= 2.2 * Math.sin(folds[f]);
          localJoints.push({ x: curLocalX, z: curLocalZ });
        }

        const worldJoints = localJoints.map(lj => {
          const wx = x + lj.x * Math.cos(rotation) + lj.z * Math.sin(rotation);
          const wz = z + lj.z * Math.cos(rotation) - lj.x * Math.sin(rotation);
          return new THREE.Vector3(wx, floorY(-wz), wz);
        });

        // 2. Build 4 sturdy vertical frame stiles (posts) with architectural feet (kaki partisi)
        for (let j = 0; j < 4; j++) {
          const postAngle = j === 0
            ? rotation + folds[0]
            : j === 3
            ? rotation + folds[2]
            : rotation + (folds[j - 1] + folds[j]) / 2;
          const baseY = worldJoints[j].y;

          // Vertical stile pillar
          const postGeom = new THREE.BoxGeometry(0.08, TOTAL_HEIGHT, 0.20);
          const postMesh = new THREE.Mesh(postGeom, black);
          postMesh.position.set(worldJoints[j].x, baseY + TOTAL_HEIGHT / 2, worldJoints[j].z);
          postMesh.rotation.y = postAngle;
          scene.add(postMesh);
          postMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(postGeom), edge));

          // Base foot stabilizer shoe (kaki partisi) resting directly on floor
          const footGeom = new THREE.BoxGeometry(0.14, 0.04, 0.28);
          const footMesh = new THREE.Mesh(footGeom, black);
          footMesh.position.set(worldJoints[j].x, baseY + 0.02, worldJoints[j].z);
          footMesh.rotation.y = postAngle;
          scene.add(footMesh);
          footMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(footGeom), edge));
        }

        // 3. Build 3 leaves (Red panel body, bottom rail, top rail, and artwork)
        const leaves = folds.map((fold, leafIndex) => {
          const angle = rotation + fold;
          const j0 = worldJoints[leafIndex];
          const j1 = worldJoints[leafIndex + 1];
          const px = (j0.x + j1.x) / 2;
          const pz = (j0.z + j1.z) / 2;
          const floor0 = j0.y;
          const floor1 = j1.y;
          const base = (floor0 + floor1) / 2;
          contactShadow(px, pz, 3.2, 1.8, angle);

          const group = new THREE.Group();
          group.position.set(px, 0, pz);
          group.rotation.y = angle;
          scene.add(group);

          // Interpolate floor height across the panel width
          const lerpFloor = u => floor0 + (floor1 - floor0) * u;

          // Red panel body (fits strictly inside frame, between bottom rail and top rail)
          const panelGeom = createSlopedBoxGeometry(
            2.2,
            0.16,
            u => lerpFloor(u) + CLEARANCE + RAIL_HEIGHT,
            u => lerpFloor(u) + TOTAL_HEIGHT - RAIL_HEIGHT
          );
          group.add(new THREE.Mesh(panelGeom, [sideRed, sideRed, red, red, red, sideRed]));
          group.add(new THREE.LineSegments(new THREE.EdgesGeometry(panelGeom), edge));

          // Bottom rail (parallel to floor, exactly at CLEARANCE above floor)
          const bottomRailGeom = createSlopedBoxGeometry(
            2.2,
            0.20,
            u => lerpFloor(u) + CLEARANCE,
            u => lerpFloor(u) + CLEARANCE + RAIL_HEIGHT
          );
          group.add(new THREE.Mesh(bottomRailGeom, black));
          group.add(new THREE.LineSegments(new THREE.EdgesGeometry(bottomRailGeom), edge));

          // Top rail (connects stiles at the top)
          const topRailGeom = createSlopedBoxGeometry(
            2.2,
            0.20,
            u => lerpFloor(u) + TOTAL_HEIGHT - RAIL_HEIGHT,
            u => lerpFloor(u) + TOTAL_HEIGHT
          );
          group.add(new THREE.Mesh(topRailGeom, black));
          group.add(new THREE.LineSegments(new THREE.EdgesGeometry(topRailGeom), edge));

          // Poster artwork plane
          const poster = document.createElement("canvas");
          poster.width = 600; poster.height = 975;
          const ctx = poster.getContext("2d");
          ctx.scale(1.5, 1.5);
          drawPoster(ctx, museumExhibits[exhibitIndex], exhibitIndex, leafIndex);
          const texture = new THREE.CanvasTexture(poster);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.generateMipmaps = false;
          textures.push(texture);

          const center = base + 2.85;
          const artGeometry = new THREE.PlaneGeometry(1.86, 3.02);
          const artwork = new THREE.Mesh(artGeometry, material(RED, plateTexture));
          artwork.position.set(0, center, 0.086);
          group.add(artwork);
          const textMaterial = material(RED, texture);
          textMaterial.transparent = true;
          textMaterial.depthWrite = false;
          const artworkText = new THREE.Mesh(artGeometry, textMaterial);
          artworkText.position.set(0, center, 0.087);
          group.add(artworkText);
          group.updateMatrixWorld(true);

          let normal = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).normalize();
          if (normal.z < 0) normal.negate();
          const leafCenter = new THREE.Vector3(px, center, pz);
          const ZOOM_DIST = 4.8;
          const zoomCam = leafCenter.clone().add(normal.clone().multiplyScalar(ZOOM_DIST));
          zoomCam.y = center;
          const zoomLook = leafCenter.clone();

          const corners = [[-0.93, center + 1.51, 0.092], [0.93, center + 1.51, 0.092], [0.93, center - 1.51, 0.092], [-0.93, center - 1.51, 0.092]]
            .map(p => group.localToWorld(new THREE.Vector3(...p)));

          return { corners, zoomCam, zoomLook, textMaterial };
        });

        return {
          target: new THREE.Vector3(x, floorY(-z) + 2.5, z),
          leaves: leaves.map(l => l.corners),
          leafText: leaves.map(l => l.textMaterial),
          zoomTargets: leaves.map(l => ({ cam: l.zoomCam, look: l.zoomLook })),
        };
      });
      const journey = createAboutJourney(codeTotem.target, designTotem.target, gallery.map(panel => panel.target));
      const legs = [journey, journey.design, ...journey.gallery, journey.return];

      // Grounded volumetric architectural accordion folding wall:
      // Seams connect all panels down to the floor grid, with 3D thickness on top and end caps.
      const frontSeams = [
        [-45, -30, 6.6],   // 0: left of AB
        [276, 164, 9.2],   // 1: right of AB / fold 1
        [293, 168, 9.3],   // 2: left of card
        [732, 221, 10.6],  // 3: right of card / fold 2
        [779, 200, 9.8],   // 4: left of O
        [951, 259, 11.6],  // 5: right of O / fold 3
        [959, 264, 11.4],  // 6: left of U
        [1089, 312, 13.0], // 7: right of U / fold 4
        [1097, 315, 12.8], // 8: left of T
        [1208, 353, 14.3], // 9: right of T
      ];

      const THICKNESS = 0.55;
      const frontTop = frontSeams.map(([x, y, d]) => world(x, y, d));
      const frontBot = frontSeams.map(([x, y, d]) => new THREE.Vector3(world(x, y, d).x, floorY(d), -d));
      const backTop = frontTop.map(ft => new THREE.Vector3(ft.x, ft.y, ft.z - THICKNESS));
      const backBot = frontBot.map(fb => new THREE.Vector3(fb.x, floorY(-(fb.z - THICKNESS)), fb.z - THICKNESS));
      for (let i = 0; i < frontBot.length - 1; i++) {
        const a = frontBot[i], b = frontBot[i + 1];
        contactShadow((a.x + b.x) / 2, (a.z + b.z) / 2 - THICKNESS / 2,
          Math.hypot(b.x - a.x, b.z - a.z) + 0.8, 2, Math.atan2(a.z - b.z, b.x - a.x));
      }

      // 1. Top caps: visible architectural thickness across the top edge of every panel
      for (let i = 0; i < frontSeams.length - 1; i++) {
        face([frontTop[i], backTop[i], backTop[i + 1], frontTop[i + 1]], sideRed);
      }

      // 2. Left and right end caps: closes the edges into depth so it looks solid
      face([backTop[0], frontTop[0], frontBot[0], backBot[0]], sideRed);
      face([frontTop[9], backTop[9], backBot[9], frontBot[9]], sideRed);

      // 3. Back faces: solid volumetric rear enclosure
      for (let i = 0; i < frontSeams.length - 1; i++) {
        face([backTop[i + 1], backTop[i], backBot[i], backBot[i + 1]], red, scene, false);
      }

      // 4. Front panels: grounded to floor with letters and about card
      lettering("AB", [frontTop[0], frontTop[1], frontBot[1], frontBot[0]], 0.0);
      face([frontTop[1], frontTop[2], frontBot[2], frontBot[1]]);
      face([frontTop[2], frontTop[3], frontBot[3], frontBot[2]]);
      face([frontTop[3], frontTop[4], frontBot[4], frontBot[3]]);
      lettering("O", [frontTop[4], frontTop[5], frontBot[5], frontBot[4]], 0.1);
      face([frontTop[5], frontTop[6], frontBot[6], frontBot[5]]);
      lettering("U", [frontTop[6], frontTop[7], frontBot[7], frontBot[6]], 0.2);
      face([frontTop[7], frontTop[8], frontBot[8], frontBot[7]]);
      lettering("T", [frontTop[8], frontTop[9], frontBot[9], frontBot[8]], 0.3);

      const panelCorners = [[294, 223, 9.29], [731, 251, 10.59], [731, 752, 10.59], [294, 780, 9.29]].map(p => world(...p));

      let width = 1, height = 1, frame = 0, visible = false;
      let baseFov = FOV, zoomFov = FOV;
      let targetX = 0, targetY = 0, lastTime = 0, entered = false;
      let travel = 0;
      let zoomAmount = 0;
      let currentZoomTarget = null;
      let lastExhibitIndex = 0;
      // Centrepiece interlude: one tagline word per stretch of the orbit around the fountain.
      const interlude = interludeRef.current;
      const interludeWords = interlude ? [...interlude.querySelectorAll("[data-word]")] : [];
      let interludeStep = -1;
      let lastLeafIndex = 0;
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const draw = time => {
        frame = 0;
        if (disposed || !visible || document.hidden) return;
        const dt = THREE.MathUtils.clamp((time - lastTime) / 1000 || 0.016, 0, 0.05);
        lastTime = time;
        const ease = 1 - Math.exp(-dt * 10);
        const scroll = THREE.MathUtils.clamp(-section.getBoundingClientRect().top / Math.max(1, section.offsetHeight - height), 0, 1);
        const destination = scrollToTravel(scroll, motion.matches);
        travel = THREE.MathUtils.clamp(motion.matches ? destination : THREE.MathUtils.lerp(travel, destination, ease), 0, legs.length);
        if (Math.abs(travel - destination) < 0.0001 && !motion.matches) travel = destination;
        const legIndex = Math.min(Math.floor(travel), legs.length - 1);
        const leg = legs[legIndex];
        const legTravel = THREE.MathUtils.clamp(travel - legIndex, 0, 1);
        // The orbit is the first half of the return leg; words land at 6%, 14%, 22% and 30%, and the
        // interlude clears at 50%, before the camera turns back to the profile wall.
        const orbit = legIndex === legs.length - 1 ? legTravel : -1;
        const step = orbit < 0.06 || orbit > 0.5 ? -1 : Math.min(interludeWords.length - 1, Math.floor((orbit - 0.06) / 0.08));
        if (interlude && step !== interludeStep) {
          interludeStep = step;
          interlude.dataset.on = String(step >= 0);
          interludeWords.forEach((word, i) => { word.dataset.on = String(step >= i); });
        }

        const activeZoom = zoomedLeafRef.current;
        const targetZoomAmount = activeZoom ? 1 : 0;
        zoomAmount = THREE.MathUtils.damp(zoomAmount, targetZoomAmount, 12, dt);
        if (Math.abs(zoomAmount - targetZoomAmount) < 0.001) {
          zoomAmount = targetZoomAmount;
        }

        const desiredFov = THREE.MathUtils.lerp(baseFov, zoomFov, zoomAmount);
        if (Math.abs(camera.fov - desiredFov) > 0.01) {
          camera.fov = desiredFov;
          camera.updateProjectionMatrix();
        }

        if (activeZoom && gallery[activeZoom.exhibitIndex]?.zoomTargets[activeZoom.leafIndex]) {
          currentZoomTarget = gallery[activeZoom.exhibitIndex].zoomTargets[activeZoom.leafIndex];
          lastExhibitIndex = activeZoom.exhibitIndex;
          lastLeafIndex = activeZoom.leafIndex;
        }

        const scrollCam = leg.camera.getPoint(legTravel);
        const scrollLook = leg.look.getPoint(legTravel);

        // On narrow portrait viewports, bias Stop 0 framing gently toward the profile card.
        if (camera.aspect < 0.88) {
          const portraitFactor = THREE.MathUtils.clamp((0.88 - camera.aspect) / 0.42, 0, 1);
          const profileFocus = Math.max(1 - THREE.MathUtils.smoothstep(travel, 0.05, 0.35), THREE.MathUtils.smoothstep(travel, 6.65, 7));
          scrollLook.x -= 1.35 * portraitFactor * profileFocus;
        }

        // Continuous mouse parallax blending (zero snapping on zoom in or out)
        const parallaxWeight = (motion.matches ? 0 : Math.max(0, 1 - travel)) * (1 - zoomAmount);
        scrollCam.x += targetX * 0.035 * parallaxWeight;
        scrollCam.y += -targetY * 0.025 * parallaxWeight;

        if (zoomAmount > 0.0001 && currentZoomTarget) {
          camera.position.lerpVectors(scrollCam, currentZoomTarget.cam, zoomAmount);
          const currentLook = scrollLook.clone().lerp(currentZoomTarget.look, zoomAmount);
          camera.lookAt(currentLook);
        } else {
          camera.position.copy(scrollCam);
          camera.lookAt(scrollLook);
        }
        camera.updateMatrixWorld();
        letterControllers.forEach(ctrl => ctrl.update(time, dt));
        projectPanel(copy, panelCorners, camera, width, height);
        const profileOpacity = Math.max(1 - THREE.MathUtils.smoothstep(travel, 0.08, 0.28), THREE.MathUtils.smoothstep(travel, 6.65, 6.95));
        copy.style.opacity = String(profileOpacity * (1 - zoomAmount));
        copy.inert = profileOpacity < 0.8 || zoomAmount > 0.1;
        projectPanel(stack, stackCorners, camera, width, height);
        stack.style.opacity = String(THREE.MathUtils.smoothstep(travel, 0.4, 0.65) * (1 - THREE.MathUtils.smoothstep(travel, 1.05, 1.35)) * (1 - zoomAmount));
        stack.inert = travel < 0.4 || travel > 1.35 || zoomAmount > 0.1;
        stack.style.setProperty("--exhibit-light", String(Math.max(0, 1 - Math.abs(travel - 1))));
        projectPanel(design, designTotem.corners, camera, width, height);
        design.style.opacity = String(THREE.MathUtils.smoothstep(travel, 1.35, 1.7) * (1 - THREE.MathUtils.smoothstep(travel, 2.05, 2.35)) * (1 - zoomAmount));
        design.inert = travel < 1.35 || travel > 2.35 || zoomAmount > 0.1;
        design.style.setProperty("--exhibit-light", String(Math.max(0, 1 - Math.abs(travel - 2))));

        const targetExhibit = activeZoom ? activeZoom.exhibitIndex : lastExhibitIndex;
        const targetLeaf = activeZoom ? activeZoom.leafIndex : lastLeafIndex;

        gallery.forEach((panel, i) => {
          const distance = Math.abs(travel - (i + 3));
          const isExhibitTarget = (targetExhibit === i);
          panel.leaves.forEach((corners, leafIndex) => {
            const element = galleryRefs.current[i * 3 + leafIndex];
            if (!element) return;
            const normalOpacity = 1 - THREE.MathUtils.smoothstep(distance, 0.25, 0.65);
            const isThisLeafTarget = isExhibitTarget && targetLeaf === leafIndex;
            element.style.setProperty("--exhibit-light", String(Math.max(0, 1 - distance) * 0.7 + (isThisLeafTarget ? zoomAmount * 0.65 : 0)));
            let finalOpacity = normalOpacity;
            if (isExhibitTarget && zoomAmount > 0) {
              finalOpacity = THREE.MathUtils.lerp(normalOpacity, isThisLeafTarget ? 1 : 0.85, zoomAmount);
            } else if (zoomAmount > 0) {
              finalOpacity = THREE.MathUtils.lerp(normalOpacity, 0, zoomAmount);
            }
            element.style.opacity = String(finalOpacity);
            if (finalOpacity > 0) projectPanel(element, corners, camera, width, height, 400, 650);
            // Canvas type hands over to the HTML panel, so the two layouts never overlap.
            const htmlShown = finalOpacity > 0 && element.style.visibility !== "hidden";
            panel.leafText[leafIndex].opacity = htmlShown ? 1 - THREE.MathUtils.smoothstep(finalOpacity, 0.05, 0.55) : 1;
            // A faded panel keeps its last projected spot, often over the totems: it must not catch the cursor
            // (the "BACA" label at the Tech Stack) or keyboard focus while it is not really there.
            const present = htmlShown && finalOpacity >= 0.5;
            element.style.pointerEvents = present ? "" : "none";
            element.inert = !present || (!isExhibitTarget && distance > 0.25) || Boolean(activeZoom && !isThisLeafTarget);
          });
        });
        setActiveStop(Math.round(travel));
        stage.style.setProperty("--room-progress", scroll);
        stage.dataset.view = travel > 6.5 ? "about" : travel > 1.7 ? "design" : travel > 0.75 ? "skills" : "about";
        const lightTarget = scrollLook.clone();
        if (currentZoomTarget) lightTarget.lerp(currentZoomTarget.look, zoomAmount);
        lighting.update(lightTarget, dt, motion.matches, zoomAmount, camera.position);
        particles.update(dt, motion.matches, zoomAmount);
        renderer.render(scene, camera);
        frame = requestAnimationFrame(draw);
      };
      const wake = () => {
        wakeRef.current = wake;
        if (!frame && visible && !document.hidden && !disposed) { lastTime = performance.now(); frame = requestAnimationFrame(draw); }
      };
      const resize = () => {
        width = stage.clientWidth;
        height = stage.clientHeight;
        renderer.setSize(width, height, false);
        const aspect = width / Math.max(1, height);
        camera.aspect = aspect;
        if (aspect < 0.88) {
          const safeAspect = Math.max(aspect, 0.38);
          baseFov = Math.min(74, THREE.MathUtils.radToDeg(2 * Math.atan(HALF_HEIGHT * (0.88 / safeAspect))));
          zoomFov = Math.min(54, THREE.MathUtils.radToDeg(2 * Math.atan(HALF_HEIGHT * (0.62 / safeAspect))));
        } else {
          baseFov = FOV;
          zoomFov = FOV;
        }
        camera.fov = THREE.MathUtils.lerp(baseFov, zoomFov, zoomAmount);
        camera.updateProjectionMatrix();
        wake();
      };
      const move = event => {
        const box = stage.getBoundingClientRect();
        targetX = (event.clientX - box.left) / box.width * 2 - 1;
        targetY = (event.clientY - box.top) / box.height * 2 - 1;
      };
      const leave = () => { targetX = 0; targetY = 0; };
      let lastShuffleTime = 0;
      const triggerShuffle = () => {
        const now = performance.now();
        if (now - lastShuffleTime < 1000) return;
        lastShuffleTime = now;
        letterControllers.forEach(ctrl => ctrl.start());
        wake();
      };
      const intersection = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) {
          letterControllers.forEach(ctrl => ctrl.start());
          if (!entered) { entered = true; section.dataset.entered = "true"; }
        }
        wake();
      });
      const observer = new ResizeObserver(resize);
      observer.observe(stage);
      intersection.observe(section);
      const onSectionClick = (e) => {
        if (!e.target.closest("." + styles.museumPanel) && !e.target.closest("." + styles.zoomControls) && zoomedLeafRef.current) {
          handleZoomLeaf(null);
        } else {
          triggerShuffle();
        }
      };
      section.addEventListener("pointermove", move, { passive: true });
      section.addEventListener("pointerleave", leave);
      section.addEventListener("click", onSectionClick);
      section.addEventListener("pointerenter", triggerShuffle);
      document.addEventListener("visibilitychange", wake);
      window.addEventListener("scroll", wake, { passive: true });
      let wheelDelta = 0;
      const onWheel = (e) => {
        if (zoomedLeafRef.current) {
          wheelDelta += Math.abs(e.deltaY);
          if (wheelDelta > 80) {
            wheelDelta = 0;
            handleZoomLeaf(null);
          }
        }
      };
      let touchStartY = 0;
      const onTouchStart = (e) => {
        touchStartY = e.touches[0]?.clientY ?? 0;
      };
      const onTouchMove = (e) => {
        if (!zoomedLeafRef.current) return;
        const currentY = e.touches[0]?.clientY ?? touchStartY;
        if (Math.abs(currentY - touchStartY) > 60) {
          handleZoomLeaf(null);
        }
      };
      window.addEventListener("wheel", onWheel, { passive: true });
      window.addEventListener("touchstart", onTouchStart, { passive: true });
      window.addEventListener("touchmove", onTouchMove, { passive: true });
      const unbindTheme = bindSceneTheme(scene, renderer, { darkBackground: ROOM_BG, invalidate: wake });
      resize();
      camera.updateMatrixWorld();
      projectPanel(copy, panelCorners, camera, width, height);
      // Compile shaders behind the page loader so entering the atrium does not stall on first frame.
      renderer.compile(scene, camera);
      section.dataset.webgl = "ready";
      cleanup = () => {
        unbindTheme();
        unbindStatues();
        cancelAnimationFrame(frame);
        observer.disconnect();
        intersection.disconnect();
        section.removeEventListener("pointermove", move);
        section.removeEventListener("pointerleave", leave);
        section.removeEventListener("click", onSectionClick);
        section.removeEventListener("pointerenter", triggerShuffle);
        document.removeEventListener("visibilitychange", wake);
        window.removeEventListener("scroll", wake);
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("touchstart", onTouchStart);
        window.removeEventListener("touchmove", onTouchMove);
        scene.traverse(object => object.geometry?.dispose());
        textures.forEach(texture => texture.dispose());
        materials.forEach(value => value.dispose());
        renderer.dispose();
        document.fonts.delete(font);
      };
    }
    init();
    const onKey = (e) => {
      if (e.key === "Escape" && zoomedLeafRef.current) {
        handleZoomLeaf(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      disposed = true;
      window.removeEventListener("keydown", onKey);
      cleanup();
    };
  }, []);

  return (
    <section className={styles.about} id="about" ref={sectionRef} aria-labelledby="about-title">
      <div className={styles.aboutStage} ref={stageRef} data-view="about">
      <canvas className={styles.aboutCanvas} ref={canvasRef} aria-hidden="true" />
      {/* Centrepiece interlude: the tagline builds word by word while the camera circles the
          fountain, with a museum wall label for the piece. Decorative; the h1 carries the name. */}
      <div className={styles.interlude} ref={interludeRef} data-on="false" aria-hidden="true">
        <p className={styles.interludeWords}>
          {["LEARN", "FROM", "EVERY", "WHERE."].map((word, i) => (
            <span key={word} className={styles.interludeLine}><span data-word data-on="false" style={{ "--i": i }}>{word}</span></span>
          ))}
        </p>
        {/* Museum "tombstone" label: big index, a rule that draws down, then title and catalogue rows. */}
        <div className={styles.interludeLabel}>
          <span className={styles.labelIndex}>09</span>
          <i className={styles.labelRule} />
          <div className={styles.labelBody}>
            <small>CENTREPIECE — GREAT HALL</small>
            <strong>Tritonen- und<br />Najadenbrunnen</strong>
            <dl>
              <div><dt>MEDIUM</dt><dd>3D scan, 70k poly</dd></div>
              <div><dt>FINISH</dt><dd>Re-inked in tiles</dd></div>
              <div><dt>STATUS</dt><dd>On view · no water</dd></div>
            </dl>
          </div>
        </div>
      </div>
      <h2 id="about-title" className={styles.aboutAccessibleTitle}>About</h2>
      <div className={styles.aboutCopy} ref={copyRef}>
        <div className={styles.aboutIndex}>
          <ShuffleText
            text="02 / ABOUT — PROFILE"
            duration={0.45}
            triggerOnHover={true}
          />
        </div>
        <div className={styles.aboutText}>
          <p className={styles.aboutLead}>I’m a UI/UX enthusiast<br />and frontend developer<br />who loves turning ideas<br />into meaningful, human<br />experiences.</p>
          <p className={styles.aboutBody}>I explore the space between design<br />and code, bringing ideas to life through<br />thoughtful interfaces, purposeful motion,<br />and the details that make a website<br />feel special. Always learning.</p>
        </div>
      </div>
      <article className={styles.stackTotem} ref={stackRef} aria-labelledby="stack-title">
        <p className={styles.stackIndex}>03 / THE TOOLKIT</p>
        <h3 id="stack-title">TECH<br />STACK.</h3>
        <p className={styles.stackIntro}>Design, development<br />& a little bit of motion.</p>
        <ul>
          <li><span>01 / FOUNDATION</span><strong>HTML · CSS · JavaScript</strong></li>
          <li><span>02 / INTERFACE</span><strong>React · Next.js</strong></li>
          <li><span>03 / MOTION</span><strong>GSAP · Three.js</strong></li>
        </ul>
        <p className={styles.stackFooter}>UI / UX ENTHUSIAST — ALWAYS LEARNING</p>
      </article>
      <article className={`${styles.stackTotem} ${styles.designTotem}`} ref={designRef} aria-labelledby="design-stack-title">
        <p className={styles.stackIndex}>04 / DESIGN TOOLKIT</p>
        <h3 id="design-stack-title">DESIGN<br />TOOLS.</h3>
        <p className={styles.stackIntro}>From a first sketch<br />to a clear visual story.</p>
        <ul>
          <li><span>01 / INTERFACE & PROTOTYPE</span><strong>Figma</strong></li>
          <li><span>02 / VISUAL CONTENT</span><strong>Canva</strong></li>
          <li><span>03 / PRACTICE</span><strong>Layout · Typography · UI / UX</strong></li>
        </ul>
        <p className={styles.stackFooter}>DESIGN WITH INTENT — BUILD WITH CURIOSITY</p>
      </article>
      {museumExhibits.flatMap((exhibit, i) => [null, ...exhibit.rows].map((row, leafIndex) => {
        const isThisZoomed = zoomedLeaf && zoomedLeaf.exhibitIndex === i && zoomedLeaf.leafIndex === leafIndex;
        return (
          <article
            className={`${styles.museumPanel} ${isThisZoomed ? styles.museumPanelZoomed : ""} cursor-target`}
            ref={element => { galleryRefs.current[i * 3 + leafIndex] = element; }}
            key={`${exhibit.title}-${leafIndex}`}
            aria-labelledby={`museum-title-${i}-${leafIndex}`}
            onClick={(e) => {
              if (e.target.closest("a")) return;
              e.stopPropagation();
              handleZoomLeaf(isThisZoomed ? null : { exhibitIndex: i, leafIndex });
            }}
            data-cursor-label={isThisZoomed ? "ZOOM OUT" : "BACA"}
            data-sfx="custom"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleZoomLeaf(isThisZoomed ? null : { exhibitIndex: i, leafIndex });
              }
            }}
          >
            <p className={styles.museumIndex}>
              {exhibit.eyebrow} / 0{leafIndex + 1}
            </p>
            {!row ? (
              <>
                <p className={styles.museumNumber}>{String(i + 5).padStart(2, "0")}</p>
                <h3 id={`museum-title-${i}-${leafIndex}`}>{exhibit.title}</h3>
                <p className={styles.museumCategory}>{exhibit.category}</p>
                <p className={styles.museumDescription}>{exhibit.overview}</p>
              </>
            ) : (
              <>
                <span className={styles.museumSequence}>0{leafIndex}</span>
                <p className={styles.museumRoleTag}>{row.tag || row.role}</p>
                <h3 className={styles.museumRoleTitle} id={`museum-title-${i}-${leafIndex}`}>{row.title}</h3>
                <p className={styles.museumRole}>{row.role}</p>
                <p className={styles.museumDescription}>{row.description}</p>
                {row.href && (
                  <a className={`${styles.museumAction} cursor-target`} href={row.href} target="_blank" rel="noopener noreferrer" data-cursor-label="CONNECT">
                    <span>{row.handle || row.role}</span>
                    <HzArrow size={16} />
                  </a>
                )}
              </>
            )}
            <p className={styles.museumCaption}>HZ / PERSONAL ARCHIVE</p>
          </article>
        );
      }))}
      {zoomedLeaf && (
        <div className={styles.zoomControls} role="region" aria-label="Kontrol Zoom Partisi">
          <button
            type="button"
            className={`${styles.zoomOutBtn} cursor-target`}
            onClick={(e) => {
              e.stopPropagation();
              handleZoomLeaf(null);
            }}
            data-cursor-label="TUTUP"
            data-sfx="custom"
            aria-label="Zoom out kembali ke ruangan"
          >
            <ZoomOut size={15} aria-hidden="true" />
            <span>ZOOM OUT</span>
            <span className={styles.zoomHint}>ESC</span>
          </button>
        </div>
      )}
      <nav className={`${styles.roomNavigation} ${zoomedLeaf ? styles.roomNavHidden : ""}`} aria-label="Explore the About room">
        <span>{activeStop === ABOUT_LEG_COUNT ? "02 / ABOUT" : `${String(activeStop + 2).padStart(2, "0")} / ${roomStops[activeStop]}`}</span>
        <span className={styles.roomProgress} aria-hidden="true"><i /></span>
        {activeStop > 0 && <button type="button" onClick={() => navigateRoom(stopToScroll(activeStop - 1))} aria-label="Previous exhibit"><HzArrow direction="left" size={16} /></button>}
        <button className="cursor-target" type="button" onClick={() => navigateRoom(stopToScroll(activeStop + 1), activeStop === ABOUT_LEG_COUNT)}>
          {activeStop === ABOUT_LEG_COUNT ? "CONTINUE TO WORK" : activeStop === 6 ? "BACK TO ABOUT" : `EXPLORE ${roomStops[activeStop + 1]}`} <HzArrow size={16} />
        </button>
      </nav>
      </div>
    </section>
  );
}
