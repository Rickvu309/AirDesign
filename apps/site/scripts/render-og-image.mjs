import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import { chartCaption, chartYear, segmentColors } from "../src/landing/agents/agents-section-art.ts"
import { markBar, markColor, markSlash, markStem } from "../src/site/airdesign-mark-art.ts"

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const repoRoot = path.resolve(siteRoot, "../..")
const outputPath = path.join(siteRoot, "public", "og-image.png")
const themeTokensCss = readFileSync(path.join(repoRoot, "packages/theme/src/tokens.css"), "utf8").split("@theme")[0]

function fontDataUri(relativePath) {
  const bytes = readFileSync(path.join(siteRoot, "node_modules", relativePath))
  return `data:font/woff2;base64,${bytes.toString("base64")}`
}

const segments = [
  [0.9, 1.3, 1.9, 2.6, 3.5],
  [1.2, 1.2, 1.3, 1.4, 1.6],
  [0.9, 0.9, 0.9, 1.0, 1.2],
]
const years = ["FY21", "FY22", "FY23", "FY24", "FY25E"]
const pixelsPerMillion = 25
const barBaseline = 262

const barsMarkup = years
  .map((year, yearIndex) => {
    let top = barBaseline
    const left = 40 + yearIndex * 84
    const stacked = segments
      .map((segment, segmentIndex) => {
        const height = Math.round(segment[yearIndex] * pixelsPerMillion)
        top -= height
        return `<div style="position:absolute;left:${left}px;top:${top}px;width:48px;height:${height}px;background:${segmentColors[segmentIndex]};"></div>`
      })
      .join("")
    const label = `<span style="position:absolute;left:${left}px;top:272px;width:48px;text-align:center;font-family:'Geist Mono Variable',monospace;font-size:11px;color:${chartYear};">${year}</span>`
    return `${stacked}${label}`
  })
  .join("")

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      ${themeTokensCss}
      @font-face {
        font-family: "Geist Variable";
        src: url("${fontDataUri("@fontsource-variable/geist/files/geist-latin-wght-normal.woff2")}") format("woff2");
        font-weight: 100 900;
        font-style: normal;
      }
      @font-face {
        font-family: "Geist Mono Variable";
        src: url("${fontDataUri("@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2")}") format("woff2");
        font-weight: 100 900;
        font-style: normal;
      }
      @font-face {
        font-family: "Newsreader Variable";
        src: url("${fontDataUri("@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2")}") format("woff2");
        font-weight: 200 800;
        font-style: normal;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      body {
        width: 1200px;
        height: 630px;
        overflow: hidden;
        background: var(--background);
        color: var(--foreground);
        font-family: "Geist Variable", system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .card {
        position: relative;
        width: 1200px;
        height: 630px;
        background: var(--background);
        box-shadow: inset 0 0 0 1px var(--navy-8);
        overflow: hidden;
      }
      .bg-chart {
        position: absolute;
        inset: 0;
        width: 1200px;
        height: 630px;
      }
      .left {
        position: absolute;
        left: 68px;
        top: 60px;
        bottom: 54px;
        width: 540px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 13px;
      }
      .brand-name {
        font-size: 27px;
        font-weight: 600;
        letter-spacing: -0.025em;
        color: var(--foreground);
      }
      .copy {
        display: flex;
        flex-direction: column;
        gap: 24px;
        margin-top: -12px;
      }
      .headline {
        font-family: "Newsreader Variable", Georgia, serif;
        font-size: 84px;
        font-weight: 400;
        line-height: 0.98;
        letter-spacing: -0.034em;
        color: var(--foreground);
      }
      .subline {
        font-size: 24px;
        font-weight: 400;
        line-height: 1.38;
        letter-spacing: -0.015em;
        color: var(--quiet);
        max-width: 460px;
      }
      .meta-row {
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        height: 32px;
        padding: 0 13px;
        border-radius: 6px;
        background: var(--navy);
        color: var(--primary-foreground);
        font-family: "Geist Mono Variable", ui-monospace, monospace;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.09em;
      }
      .meta-text {
        font-size: 16px;
        font-weight: 500;
        letter-spacing: -0.01em;
        color: var(--quiet);
      }
      .slide-card {
        position: absolute;
        left: 648px;
        top: 88px;
        width: 484px;
        height: 318px;
        border-radius: 14px;
        background: var(--background);
        box-shadow:
          0 0 0 1px var(--black-10),
          0 28px 72px var(--strong-15),
          0 4px 14px var(--navy-6);
      }
      .slide-title {
        position: absolute;
        left: 32px;
        top: 28px;
        font-size: 21px;
        font-weight: 600;
        letter-spacing: -0.02em;
        color: var(--navy);
      }
      .slide-caption {
        position: absolute;
        left: 32px;
        top: 58px;
        font-size: 13px;
        font-weight: 400;
        color: ${chartCaption};
      }
      .slide-baseline {
        position: absolute;
        left: 32px;
        right: 32px;
        top: 262px;
        height: 1px;
        background: var(--border);
      }
      .status-pill {
        position: absolute;
        left: 616px;
        top: 422px;
        height: 58px;
        display: inline-flex;
        align-items: center;
        gap: 13px;
        padding: 0 24px 0 8px;
        border-radius: 9999px;
        background: var(--background);
        box-shadow:
          0 0 0 1px var(--navy-8),
          0 16px 38px var(--strong-18),
          0 2px 8px var(--navy-6);
        font-size: 17px;
        font-weight: 600;
        letter-spacing: -0.015em;
        color: var(--foreground);
      }
      .status-check {
        width: 42px;
        height: 42px;
        border-radius: 9999px;
        display: flex;
        align-items: center;
        justify-content: center;
        background-image: var(--fill-marketing);
        box-shadow:
          inset 0 1px 0 var(--white-40),
          0 0 0 1px var(--fill-marketing-bottom);
        color: var(--primary-foreground);
      }
      .domain {
        position: absolute;
        right: 68px;
        bottom: 58px;
        font-family: "Geist Mono Variable", ui-monospace, monospace;
        font-size: 15px;
        font-weight: 500;
        letter-spacing: 0.02em;
        color: ${chartCaption};
      }
    </style>
  </head>
  <body>
    <div class="card">
      <svg class="bg-chart" viewBox="0 0 1200 630" fill="none">
        <defs>
          <linearGradient id="area" gradientUnits="userSpaceOnUse" x1="0" y1="260" x2="0" y2="630">
            <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.16" />
            <stop offset="100%" stop-color="var(--primary)" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g stroke="var(--steel)" stroke-opacity="0.7" stroke-width="1" stroke-dasharray="2 5">
          <line x1="0" y1="370" x2="1200" y2="370" />
          <line x1="0" y1="455" x2="1200" y2="455" />
          <line x1="0" y1="540" x2="1200" y2="540" />
        </g>
        <path d="M0,520 L30,512 L60,516 L90,506 L120,508 L150,515 L180,510 L210,517 L240,512 L270,504 L300,507 L330,499 L360,502 L390,486 L420,478 L450,472 L480,468 L510,458 L540,461 L570,456 L600,452 L630,446 L660,449 L690,442 L720,432 L750,425 L780,418 L810,406 L840,398 L870,388 L900,380 L930,374 L960,362 L990,356 L1020,350 L1050,336 L1080,328 L1110,322 L1140,308 L1170,300 L1200,292 L1200,630 L0,630 Z" fill="url(#area)" />
        <path d="M0,520 L30,512 L60,516 L90,506 L120,508 L150,515 L180,510 L210,517 L240,512 L270,504 L300,507 L330,499 L360,502 L390,486 L420,478 L450,472 L480,468 L510,458 L540,461 L570,456 L600,452 L630,446 L660,449 L690,442 L720,432 L750,425 L780,418 L810,406 L840,398 L870,388 L900,380 L930,374 L960,362 L990,356 L1020,350 L1050,336 L1080,328 L1110,322 L1140,308 L1170,300 L1200,292" stroke="var(--primary-strong)" stroke-opacity="0.72" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>

      <div class="left">
        <div class="brand">
          <svg viewBox="0 0 64 64" width="34" height="34">
            <path d="M13 57l19-50 19 50" fill="none" stroke="${markColor}" stroke-width="${markStem}" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M6 44l52-14" fill="none" stroke="${markSlash}" stroke-width="${markBar}" stroke-linecap="round" />
          </svg>
          <span class="brand-name">AirDesign</span>
        </div>

        <div class="copy">
          <h1 class="headline">Clarity is<br />the edge.</h1>
          <p class="subline">Free deck design for you,<br />Aira, Claude, and Codex.</p>
        </div>

        <div class="meta-row">
          <span class="badge">GOOD DECK</span>
          <span class="meta-text">Unlimited decks · PDF export · $0 forever</span>
        </div>
      </div>

      <div class="slide-card">
        <span class="slide-title">Enterprise carried the quarter</span>
        <span class="slide-caption">Revenue by customer segment, $M</span>
        ${barsMarkup}
        <div class="slide-baseline"></div>
      </div>

      <div class="status-pill">
        <span class="status-check">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        Zero follow-up questions.
      </div>

      <span class="domain">airdesign.app</span>
    </div>
  </body>
</html>`

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  await page.setContent(html, { waitUntil: "load" })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: outputPath, type: "png" })
} finally {
  await browser.close()
}
