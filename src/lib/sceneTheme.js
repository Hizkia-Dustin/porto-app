import { getTheme, subscribeTheme } from "./theme";

// Re-ink the existing draw calls for the light theme without rebuilding geometry or resetting cameras.
// Light theme = ink on dimmed warm clay: dark surfaces become paper, light marks become ink, and the
// saturated red accent stays red (#9c1128). Materials with userData.keepColor are left untouched
// (people, photos), and `reink: false` skips the shader entirely (realistic, textured scenes).
export function bindSceneTheme(scene, renderer, { darkBackground, alpha = 1, invalidate, reink = true }) {
  const light = { value: getTheme() === "light" ? 1 : 0 };
  const seen = new Set();
  if (reink) {
    scene.traverse((object) => {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.filter(Boolean).forEach((material) => {
        if (seen.has(material) || material.userData?.keepColor) return;
        seen.add(material);
        const compile = material.onBeforeCompile;
        const cacheKey = material.customProgramCacheKey();
        material.onBeforeCompile = (shader, gl) => {
          compile.call(material, shader, gl);
          shader.uniforms.hzLightTheme = light;
          shader.fragmentShader = `uniform float hzLightTheme;\n${shader.fragmentShader}`.replace(/}\s*$/, `
            if (hzLightTheme > 0.5) {
              vec3 c = gl_FragColor.rgb;
              float high = max(c.r, max(c.g, c.b));
              float low = min(c.r, min(c.g, c.b));
              float sat = high > 0.0 ? (high - low) / high : 0.0;
              float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
              // Bright, saturated reds are the accent; dark oxblood surfaces are not.
              float accent = smoothstep(0.45, 0.7, sat) * smoothstep(0.35, 0.6, high) * step(c.g, c.r * 0.7);
              vec3 paper = vec3(0.812, 0.773, 0.722);
              vec3 ink = vec3(0.149, 0.122, 0.114);
              vec3 reinked = mix(paper, ink, smoothstep(0.02, 0.75, lum));
              gl_FragColor.rgb = mix(reinked, vec3(0.612, 0.067, 0.157), accent);
            }
          }`);
        };
        material.customProgramCacheKey = () => `${cacheKey}-hz-theme-v2`;
        material.needsUpdate = true;
      });
    });
  }
  const update = () => {
    light.value = getTheme() === "light" ? 1 : 0;
    renderer.setClearColor(light.value && reink ? "#cfc5b8" : darkBackground, alpha);
    invalidate();
  };
  update();
  return subscribeTheme(update);
}
