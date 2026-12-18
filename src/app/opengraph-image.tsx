import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Baddies: try any makeup look on your own face. Join the waitlist.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Read once: the share card doesn't depend on the request. Everything is local,
// so building it never needs the network. (Instrument Serif: SIL Open Font License.)
const [hero, serif] = await Promise.all([
  readFile(join(process.cwd(), "src/assets/looks/hero.jpg"), "base64"),
  readFile(join(process.cwd(), "src/assets/fonts/InstrumentSerif-Italic.ttf")),
]);
const heroSrc = `data:image/jpeg;base64,${hero}`;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#0c0709",
          backgroundImage:
            "radial-gradient(circle at 78% 40%, rgba(255,42,127,0.45), transparent 45%), radial-gradient(circle at 10% 90%, rgba(201,169,255,0.18), transparent 40%)",
          color: "#fff2f6",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 0 0 80px", width: 700 }}>
          <div style={{ display: "flex", fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 64, lineHeight: 1 }}>
            baddies<span style={{ color: "#ff4d97", fontSize: 34, marginLeft: 6 }}>*</span>
          </div>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 700, lineHeight: 1.02, marginTop: 34, letterSpacing: -2 }}>
            Try any look on your own face.
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#e3c9d3", marginTop: 22 }}>The AI makeup app. Join the waitlist.</div>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 40,
              padding: "18px 36px",
              borderRadius: 999,
              background: "linear-gradient(135deg, #ff5aa0, #ff2a7f)",
              fontSize: 28,
              fontWeight: 700,
            }}
          >
            Get early access
          </div>
        </div>
        <img
          src={heroSrc}
          alt=""
          width={405}
          height={540}
          style={{ position: "absolute", right: 70, top: 45, borderRadius: 36, objectFit: "cover", border: "2px solid rgba(255,179,207,0.35)" }}
        />
      </div>
    ),
    { ...size, fonts: [{ name: "Instrument Serif", data: serif, style: "italic", weight: 400 }] },
  );
}
