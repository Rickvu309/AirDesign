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
export const browserDrift = {
  "logo-wall": {
    limit: 1400,
    reason:
      "Chrome paints a contain-fit background picture in a fractional box up to 3 px off its exact size; the PDF matches the exact size and Chrome's own <img object-fit>",
  },
}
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
  return { ...node, text: null, children: node.children.map(withoutUnpainted) }
}

const fixtures = path.join(repo, "tests/browser/fixtures")

async function sampleAssets() {
  const { samplePictures } = await packageBuild(repo, "@airdesign/taste", "testing/sample-pictures.js")
  return new Map(Object.entries(samplePictures).map(([file, asset]) => [asset, path.join(fixtures, file)]))
}

function iconNames(nodes, into = new Set()) {
  for (const node of nodes) {
    if (node.geometry?.kind === "icon") into.add(node.geometry.name)
    iconNames(node.children, into)
  }
  return into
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
  const { effectScenes } = await packageBuild(repo, "@airdesign/pdf", "testing/effect-scenes.js")
  const { theme } = taste.styles[1]
  const size = taste.formats[0].size
  const estimate = doom.measureWith({})
  const blocks = taste
    .blocks()
    .filter(({ name }) => only.length === 0 || only.includes(name))
    .map(({ name }) => {
      const tree = taste.block(name, sampleOf(name), { theme, size })
      const { doom: fold, slides } = laidOut(name, tree, { theme, size })
      const nodes = (doom.resolveSlide(fold, slides[0], estimate) ?? []).map(withoutUnpainted)
      const background = doom.slideBackground(fold, slides[0])
      return { name, size, nodes, background }
    })
  const samples = effectScenes().filter(({ name }) => only.length === 0 || only.includes(name))
  return [...blocks, ...samples]
}

async function browserPictures(list, assets) {
  const { SlidePaint, loadIcon } = await packageBuild(repo, "@airdesign/render")
  await Promise.all([...iconNames(list.flatMap(({ nodes }) => nodes))].map(loadIcon))
  const urls = new Map(
    [...assets].map(([asset, file]) => [
      asset,
      `data:${file.endsWith(".png") ? "image/png" : "image/jpeg"};base64,${fs.readFileSync(file).toString("base64")}`,
    ]),
  )
  const assetUrl = (asset) => urls.get(asset)
  const require = createRequire(path.join(repo, "packages/render/package.json"))
  const { createElement } = await import(require.resolve("react"))
  const { renderToStaticMarkup } = await import(require.resolve("react-dom/server"))
  const { chromium } = await import("@playwright/test")
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width, height: width }, deviceScaleFactor: 1 })
    page.setDefaultTimeout(300_000)
    const pictures = []
    for (const scene of list) {
      const html = renderToStaticMarkup(createElement(SlidePaint, { ...scene, width, assetUrl }))
      await page.setContent(`<!doctype html><html><body style="margin:0;background:white">${html}</body></html>`)
      const used = [...urls.values()].filter((url) => html.includes(url))
      await page.evaluate(async (sources) => {
        await Promise.all(sources.map((source) => Object.assign(new Image(), { src: source }).decode()))
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      }, used)
      pictures.push(PNG.sync.read(await page.locator("[data-slide-paint]").screenshot()))
    }
    return pictures
  } finally {
    await browser.close()
  }
}

async function pdfPictures(list, assets) {
  const { writePdf } = await packageBuild(repo, "@airdesign/pdf")
  const { paintedIcon } = await packageBuild(repo, "@airdesign/render")
  const { size } = list[0]
  if (list.some((scene) => scene.size.w !== size.w || scene.size.h !== size.h))
    throw new Error("Every parity scene must share one slide size, since they go into one PDF.")
  const started = performance.now()
  const bytes = await writePdf({
    title: "Taste kit parity",
    size,
    slides: list.map(({ name, nodes, background }) => ({ id: name, name, nodes, background })),
    asset: async (asset) => (assets.has(asset) ? new Uint8Array(fs.readFileSync(assets.get(asset))) : undefined),
    icon: paintedIcon,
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
  const assets = await sampleAssets()
  const painted = await browserPictures(list, assets)
  const written = await pdfPictures(list, assets)
  fs.writeFileSync(path.join(out, "kit.pdf"), written.bytes)
  const scores = list.map(({ name }, at) => {
    const { off, diff } = difference(painted[at], written.pictures[at])
    return { name, off, picture: () => sideBySide([painted[at], written.pictures[at], diff]) }
  })
  scores.sort((a, b) => b.off - a.off)
  for (const score of scores.slice(0, 12)) fs.writeFileSync(path.join(out, `${score.name}.png`), score.picture())
  const over = scores.filter(({ name, off }) => off > (browserDrift[name]?.limit ?? blockLimit))
  console.log(
    `${String(list.length)} blocks and effect samples, one PDF of ${String(written.bytes.length)} B written in ${written.wrote.toFixed(0)} ms; pixels whose 3x3 mean is off by more than ${String(blurTolerance)}/255 and that lie more than ${String(pixelTolerance)}/255 outside the other picture's 3x3 range, at most ${String(blockLimit)} such pixels per block`,
  )
  for (const score of scores.slice(0, 12)) console.log(`${String(score.off)}\t${score.name}`)
  for (const [name, { limit, reason }] of Object.entries(browserDrift))
    if (scores.some((score) => score.name === name)) console.log(`${name} may reach ${String(limit)}: ${reason}`)
  console.log(`browser | PDF | difference sheets for the worst 12 in ${out}`)
  if (over.length > 0) {
    console.error(
      `${String(over.length)} blocks paint differently in the PDF: ${over.map(({ name }) => name).join(", ")}`,
    )
    process.exitCode = 1
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
