import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import { markBar, markColor, markSlash, markStem } from "../src/site/airdesign-mark-art.ts"

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const repoRoot = path.resolve(siteRoot, "../..")
const outputPath = path.join(siteRoot, "public", "og-image.png")
const themeTokensCss = readFileSync(path.join(repoRoot, "packages/theme/src/tokens.css"), "utf8").split("@theme")[0]

function fontDataUri(relativePath) {
  const bytes = readFileSync(path.join(siteRoot, "node_modules", relativePath))
  return `data:font/woff2;base64,${bytes.toString("base64")}`
}

const ghosts = [
  { cls: "ghost-1", x: 32, y: -30, deg: -14, opacity: 0.06 },
  { cls: "ghost-2", x: 19, y: -18, deg: -9, opacity: 0.13 },
  { cls: "ghost-3", x: 8, y: -8, deg: -4.5, opacity: 0.22 },
]

const ghostStyles = ghosts
  .map(
    ({ cls, x, y, deg, opacity }) =>
      `.${cls} { transform: translate(${x}px, ${y}px) rotate(${deg}deg); opacity: ${opacity}; }`,
  )
  .join("\n      ")

const ghostMarkup = ghosts
  .map(({ cls }) => `<div class="ghost ${cls}"><span class="word">pages.</span></div>`)
  .join("\n              ")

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
      .top {
        position: absolute;
        left: 64px;
        right: 64px;
        top: 50px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
        font-size: 24px;
        font-weight: 600;
        letter-spacing: -0.025em;
        color: var(--foreground);
      }
      .domain {
        font-family: "Geist Mono Variable", ui-monospace, monospace;
        font-size: 15px;
        color: var(--faint);
      }
      .stage {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding-top: 12px;
      }
      .row {
        position: relative;
        display: flex;
        align-items: baseline;
        gap: 28px;
      }
      .word {
        font-family: "Newsreader Variable", Georgia, serif;
        font-size: 94px;
        font-weight: 400;
        line-height: 0.96;
        letter-spacing: -0.038em;
        color: var(--ink);
      }
      .slot {
        position: relative;
        display: inline-block;
      }
      .ghost {
        position: absolute;
        inset: 0;
        padding: 8px 22px 14px;
        border: 1.5px dashed var(--primary-top);
        pointer-events: none;
      }
      ${ghostStyles}
      .active-box {
        position: relative;
        padding: 8px 22px 14px;
        border: 2px solid var(--layer-hover-edge);
        background: var(--slide-marquee-fill);
      }
      .handle {
        position: absolute;
        width: 10px;
        height: 10px;
        background: var(--background);
        border: 2px solid var(--layer-hover-edge);
      }
      .snap-guide {
        position: absolute;
        left: -340px;
        right: -61px;
        bottom: 38px;
        border-top: 1px solid var(--snap-guide);
        opacity: 0.65;
      }
      .snap-pill {
        position: absolute;
        left: 50%;
        top: -32px;
        transform: translateX(-50%);
        padding: 3px 9px;
        border-radius: 3px;
        background: var(--snap-guide);
        color: var(--primary-foreground);
        font-family: "Geist Mono Variable", ui-monospace, monospace;
        font-size: 12px;
        font-weight: 500;
        white-space: nowrap;
      }
      .cursor-anchor {
        position: absolute;
        right: 0;
        bottom: 0;
        width: 0;
        height: 0;
        pointer-events: none;
        z-index: 20;
        filter: drop-shadow(0 3px 6px var(--navy-10));
      }
      .cursor-arrow {
        position: absolute;
        left: -2px;
        top: -2px;
        display: block;
      }
      .cursor-tag {
        position: absolute;
        left: 15px;
        top: 14px;
        padding: 6px 13px;
        border-radius: 3px 15px 15px 15px;
        background: var(--primary-strong);
        color: var(--primary-foreground);
        font-family: "Geist Variable", system-ui, sans-serif;
        font-size: 15px;
        font-weight: 500;
        letter-spacing: -0.01em;
        white-space: nowrap;
      }
      .foot {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 52px;
        text-align: center;
        font-size: 21px;
        letter-spacing: -0.015em;
        color: var(--muted-foreground);
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="top">
        <div class="brand">
          <svg viewBox="0 0 64 64" width="32" height="32" fill="none">
            <path d="M13 57l19-50 19 50" stroke="${markColor}" stroke-width="${markStem}" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M6 44l52-14" stroke="${markSlash}" stroke-width="${markBar}" stroke-linecap="round" />
          </svg>
          <span>AirDesign</span>
        </div>
        <span class="domain">airdesign.app</span>
      </div>

      <div class="stage">
        <div class="row">
          <div class="snap-guide"></div>
          <span class="word">Make decks and</span>
          <div class="slot">
            ${ghostMarkup}
            <div class="active-box">
              <div class="snap-pill">0° snapped</div>
              <span class="handle" style="left:-6px;top:-6px;"></span>
              <span class="handle" style="right:-6px;top:-6px;"></span>
              <span class="handle" style="left:-6px;bottom:-6px;"></span>
              <span class="handle" style="right:-6px;bottom:-6px;"></span>
              <span class="word">pages.</span>
              <div class="cursor-anchor">
                <svg class="cursor-arrow" viewBox="0 0 24 26" width="24" height="26" fill="var(--primary-strong)" stroke="var(--background)" stroke-width="1.7" stroke-linejoin="round">
                  <path d="M2 2 22 16 11.5 16.5 6 25Z" />
                </svg>
                <span class="cursor-tag">Aira</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="foot">AirDesign is one studio where you and your agent design. Free forever.</div>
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
