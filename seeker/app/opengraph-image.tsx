import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

// The site's social card, via Next's opengraph-image file convention at the
// root, so every route inherits it (app/layout.tsx explains the metadata
// rules that keep the auto-fill working).
//
// This is the one .tsx where literal hex is sanctioned (steering design.md):
// Satori does not see Tailwind or the CSS custom properties, so the navy
// palette from globals.css is restated here: #0E0E24 background, #F2F3FA
// text, #8F96C2 secondary text, #FF5522 brand, #6B7CFF chart blue. It must
// not leak into any file that renders in the browser.
//
// No `fonts` array: next/og's bundled default is Geist Regular, the app's
// own face. Flexbox only (Satori has no grid), and `display: flex` on every
// multi-child container. The brand mark is read from public/brand/ and
// inlined as base64 while the file is statically generated at build time.

export const alt = "Cantle — lend and borrow on Solana"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default async function Image() {
  const mark = await readFile(
    join(process.cwd(), "public/brand/cantle-mark.png")
  )
  const markSrc = `data:image/png;base64,${mark.toString("base64")}`

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: "#0E0E24",
        backgroundImage:
          "radial-gradient(circle at 100% 0%, rgba(255,85,34,0.28) 0%, rgba(107,124,255,0.18) 35%, rgba(14,14,36,0) 65%)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 40,
          padding: "80px 80px 0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* The mark PNG is black on transparent, so it sits on a light
              tile to read on navy. */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 88,
              height: 88,
              borderRadius: 20,
              backgroundColor: "#F2F3FA",
            }}
          >
            <img src={markSrc} width={64} height={64} alt="" />
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 34,
              fontWeight: 600,
              color: "#F2F3FA",
            }}
          >
            Cantle
          </div>
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 64,
            lineHeight: 1.1,
            color: "#F2F3FA",
          }}
        >
          Lend and borrow on Solana
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 30,
            lineHeight: 1.35,
            color: "#8F96C2",
          }}
        >
          Kamino and Jupiter Lend in one non-custodial app. You pick the venue.
        </div>
      </div>
      <div
        style={{
          display: "flex",
          height: 16,
          backgroundImage: "linear-gradient(90deg, #FF5522 0%, #6B7CFF 100%)",
        }}
      />
    </div>,
    { ...size }
  )
}
