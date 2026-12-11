import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site.mjs";

// Share card (LinkedIn, WhatsApp, X, Google Discover): the hero's type on the room's oxblood, with the
// accent hairline + index marker used across the portfolio.
export const alt = SITE.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  const bagke = await readFile(join(process.cwd(), "public/fonts/BagkeMere-Regular.otf"));
  const mono = { fontFamily: "monospace", fontSize: 22, letterSpacing: 5 };
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#1f080c", color: "#f3e9e2" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: "Bagke", fontSize: 40, lineHeight: 1 }}>HZ</div>
          <div style={{ ...mono, color: "rgba(243,233,226,.6)" }}>PORTFOLIO 2026</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, ...mono, color: "#ff2d5a" }}>
            00 — INDEX
            <div style={{ width: 80, height: 2, background: "#ff2d5a" }} />
          </div>
          <div style={{ fontFamily: "Bagke", fontSize: 148, lineHeight: 1, marginTop: 28 }}>HIZKIA DUSTIN</div>
          <div style={{ fontFamily: "Bagke", fontSize: 92, lineHeight: 1, marginTop: 10, color: "#ff2d5a" }}>SITEPU.</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", ...mono, fontSize: 20, color: "rgba(243,233,226,.72)" }}>
          <div>WEB 3D / COMPUTER VISION / WEBGIS / MOTION</div>
          <div>HIZKIA-SITEPU.VERCEL.APP</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Bagke", data: bagke, style: "normal", weight: 400 }] },
  );
}
