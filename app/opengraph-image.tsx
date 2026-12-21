import { ImageResponse } from "next/og";

/**
 * Share card (1200x630) generated at build time: wordmark, one line of copy
 * and a circuit trace in the brand red on near-black.
 */
export const alt = "NexusHub — a developer workspace with agents built in";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const red = "#e5484d";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#0b0909",
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.07) 1px, transparent 0), radial-gradient(ellipse 60% 70% at 85% 30%, rgba(229,72,77,0.22), transparent 70%)",
          backgroundSize: "28px 28px, 100% 100%",
          color: "#f4efee",
          fontFamily: "monospace",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 10,
              background: red,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 30,
              fontWeight: 700,
              color: "#0b0909",
            }}
          >
            {">_"}
          </div>
          <div style={{ display: "flex", fontSize: 30, letterSpacing: 6, fontWeight: 700 }}>
            NEXUS<span style={{ color: red }}>HUB</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 860 }}>
          <div style={{ fontSize: 72, lineHeight: 1.02, letterSpacing: -2, fontWeight: 700, fontFamily: "sans-serif" }}>
            Your projects, tasks and files. Agents that triage them.
          </div>
          <div style={{ fontSize: 26, color: "#a89f9d" }}>
            {"$ run triage → 4 findings · 3 changes waiting for approval"}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div
              key={i}
              style={{
                width: i === 3 ? 120 : 64,
                height: 6,
                borderRadius: 3,
                background: i === 3 ? red : "rgba(255,255,255,0.14)",
              }}
            />
          ))}
        </div>
      </div>
    ),
    size,
  );
}
