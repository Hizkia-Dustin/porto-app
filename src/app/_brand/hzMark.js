import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Logo HZ: monogram Bagke warna gelap di atas merah aksen, sama dengan avatar di panel kontak.
const ACCENT = "#ff2d5a"; // --surface-accent (dark theme)
const INK = "#160000"; // --cr-on-accent

export async function renderHzMark(size, { round }) {
  const bagke = await readFile(join(process.cwd(), "public/fonts/BagkeMere-Regular.otf"));
  const { width } = size;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: ACCENT,
          borderRadius: round ? "50%" : 0,
          color: INK,
          fontFamily: "Bagke",
          fontSize: width * 0.52,
          lineHeight: 1,
          letterSpacing: width * -0.01,
          // Metrik Bagke menaruh glyph terlalu tinggi; padding ini menurunkannya ke tengah optis.
          paddingTop: width * 0.38,
        }}
      >
        HZ
      </div>
    ),
    { ...size, fonts: [{ name: "Bagke", data: bagke, style: "normal", weight: 400 }] },
  );
}
