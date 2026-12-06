import fs from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { PNG } from "pngjs"
import { packageBuild } from "./package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
export const pixelTolerance = 16
export const blurTolerance = 48
export const blockLimit = 64
const width = 1920

function blurred({ width: w, height: h, data }) {
  const out = new Float32Array(w * h * 3)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      for (let channel = 0; channel < 3; channel += 1) {
        let sum = 0
        let count = 0
        for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny += 1)
          for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx += 1) {
            sum += data[(ny * w + nx) * 4 + channel]
            count += 1
          }
        out[(y * w + x) * 3 + channel] = sum / count
      }
  return out
}

function outside(a, b, pixel) {
  const x = pixel % a.width
  const y = Math.floor(pixel / a.width)
  let gap = 0
  for (let channel = 0; channel < 3; channel += 1) {
    let low = 255
    let high = 0
    for (let ny = Math.max(0, y - 1); ny <= Math.min(b.height - 1, y + 1); ny += 1)
      for (let nx = Math.max(0, x - 1); nx <= Math.min(b.width - 1, x + 1); nx += 1) {
        const value = b.data[(ny * b.width + nx) * 4 + channel]
        low = Math.min(low, value)
        high = Math.max(high, value)
      }
    const value = a.data[pixel * 4 + channel]
    gap = Math.max(gap, low - value, value - high)
  }
  return gap
}

export function difference(a, b) {
  const diff = new PNG({ width: a.width, height: a.height })
  const softA = blurred(a)
  const softB = blurred(b)
  let off = 0
  for (let pixel = 0; pixel < a.width * a.height; pixel += 1) {
    let gap = 0
    for (let channel = 0; channel < 3; channel += 1)
      gap = Math.max(gap, Math.abs(softA[pixel * 3 + channel] - softB[pixel * 3 + channel]))
    const bad = gap > blurTolerance && (outside(a, b, pixel) > pixelTolerance || outside(b, a, pixel) > pixelTolerance)
    if (bad) off += 1
    const shade = 255 - Math.round(gap)
    diff.data.set(bad ? [255, 0, 0, 255] : [shade, shade, shade, 255], pixel * 4)
  }
  return { off, diff }
}

export function withoutUnpainted(node) {
  return {
    ...node,
    text: null,
    fills: node.fills.filter((paint) => paint.kind !== "image"),
    children: node.children.filter((child) => child.geometry?.kind !== "icon").map(withoutUnpainted),
  }
}

function sideBySide(pictures) {
  const { width: w, height: h } = pictures[0]
  const sheet = new PNG({ width: w * pictures.length, height: h })
  pictures.forEach((picture, column) => PNG.bitblt(picture, sheet, 0, 0, w, h, column * w, 0))
  return PNG.sync.write(sheet)
}

async function scenes(only) {
  const taste = await packageBuild(repo, "@airdesign/taste")
  const doom = await packageBuild(repo, "@airdesign/doom")
  const { sampleOf } = await packageBuild(repo, "@airdesign/taste", "testing/samples.js")
  const { laidOut } = await packageBuild(repo, "@airdesign/taste", "blocks/laid-out.js")
  const { theme } = taste.styles[1]
  const size = taste.formats[0].size
  const estimate = doom.measureWith({})
  return taste
    .blocks()
    .filter(({ name }) => only.length === 0 || only.includes(name))
    .map(({ name }) => {
      const tree = taste.block(name, sampleOf(name), { theme, size })
      const { doom: fold, slides } = laidOut(name, tree, { theme, size })
      const nodes = (doom.resolveSlide(fold, slides[0], estimate) ?? [])
        .filter((node) => node.geometry?.kind !== "icon")
        .map(withoutUnpainted)
      const background = doom.slideBackground(fold, slides[0]).filter((paint) => paint.kind !== "image")
      return { name, size, nodes, background }
    })
}

async function browserPictures(list) {
  const { SlidePaint } = await packageBuild(repo, "@airdesign/render")
  const require = createRequire(path.join(repo, "packages/render/package.json"))
  const { createElement } = await import(require.resolve("react"))
  const { renderToStaticMarkup } = await import(require.resolve("react-dom/server"))
  const { chromium } = await import("@playwright/test")
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width, height: width }, deviceScaleFactor: 1 })
    const pictures = []
    for (const scene of list) {
      const html = renderToStaticMarkup(createElement(SlidePaint, { ...scene, width }))
      await page.setContent(`<!doctype html><html><body style="margin:0;background:white">${html}</body></html>`)
      pictures.push(PNG.sync.read(await page.locator("[data-slide-paint]").screenshot()))
    }
    return pictures
  } finally {
    await browser.close()
  }
}

async function pdfPictures(list) {
  const { writePdf } = await packageBuild(repo, "@airdesign/pdf")
  const size = list[0].size
  const started = performance.now()
  const bytes = await writePdf({
    title: "Taste kit parity",
    size,
    slides: list.map(({ name, nodes, background }) => ({ id: name, name, nodes, background })),
    asset: async () => undefined,
    font: async () => new Uint8Array(),
    link: () => undefined,
  })
  const wrote = performance.now() - started
  const require = createRequire(path.join(repo, "apps/web/package.json"))
  const pdfjs = await import(require.resolve("pdfjs-dist/legacy/build/pdf.mjs"))
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
  const pictures = []
  for (let number = 1; number <= doc.numPages; number += 1) {
    const page = await doc.getPage(number)
    const viewport = page.getViewport({ scale: width / (size.w * 0.75) })
    const { canvas, context } = doc.canvasFactory.create(viewport.width, viewport.height)
    context.fillStyle = "white"
    context.fillRect(0, 0, viewport.width, viewport.height)
    await page.render({ canvasContext: context, viewport, canvas, background: "white" }).promise
    pictures.push(PNG.sync.read(canvas.toBuffer("image/png")))
  }
  return { pictures, bytes, wrote }
}

async function main() {
  const only = process.argv.slice(2)
  const out = path.join(os.tmpdir(), "pdf-parity")
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  const list = await scenes(only)
  const [painted, written] = await Promise.all([browserPictures(list), pdfPictures(list)])
  fs.writeFileSync(path.join(out, "kit.pdf"), written.bytes)
  const scores = list.map(({ name }, at) => {
    const { off, diff } = difference(painted[at], written.pictures[at])
    return { name, off, picture: () => sideBySide([painted[at], written.pictures[at], diff]) }
  })
  scores.sort((a, b) => b.off - a.off)
  for (const score of scores.slice(0, 12)) fs.writeFileSync(path.join(out, `${score.name}.png`), score.picture())
  const over = scores.filter(({ off }) => off > blockLimit)
  console.log(
    `${String(list.length)} blocks, one PDF of ${String(written.bytes.length)} B written in ${written.wrote.toFixed(0)} ms; pixels whose 3x3 mean is off by more than ${String(blurTolerance)}/255 and that lie more than ${String(pixelTolerance)}/255 outside the other picture's 3x3 range, at most ${String(blockLimit)} such pixels per block`,
  )
  for (const score of scores.slice(0, 12)) console.log(`${String(score.off)}\t${score.name}`)
  console.log(`browser | PDF | difference sheets for the worst 12 in ${out}`)
  if (over.length > 0) {
    console.error(
      `${String(over.length)} blocks paint differently in the PDF: ${over.map(({ name }) => name).join(", ")}`,
    )
    process.exitCode = 1
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
