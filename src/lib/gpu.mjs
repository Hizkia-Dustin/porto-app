// True when WebGL would run on a software rasteriser (SwiftShader, llvmpipe, WARP...): no GPU, a
// blocklisted driver, or a headless test browser. The 3D rooms then take minutes to compile and
// freeze the page, so the sections show their plain fallbacks instead. Checked once per page.
let cached;

export function softwareGpu() {
  if (cached !== undefined) return cached;
  cached = false;
  if (typeof document === "undefined") return cached;
  try {
    const canvas = document.createElement("canvas");
    // Browsers refuse this flag when the context would be software-rendered.
    const fast = canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true });
    if (!fast) {
      cached = Boolean(document.createElement("canvas").getContext("webgl"));
      return cached;
    }
    const info = fast.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(fast.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : fast.RENDERER));
    cached = /swiftshader|llvmpipe|softpipe|software|basic render driver/i.test(renderer);
    fast.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}
