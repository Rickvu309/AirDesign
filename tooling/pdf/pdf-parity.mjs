import fs from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { PNG } from "pngjs"
import { fontShelf, shelfFolder } from "./font-shelf.mjs"
import { packageBuild } from "../shared/package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
export const pixelTolerance = 16
export const blurTolerance = 48
export const blockLimit = 24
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

const fixtures = path.join(repo, "tests/browser/fixtures")

const mimes = { ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" }

const decodedKinds = {
  webp: { fit: "fill", make: (picture) => picture.webp({ quality: 90 }).toBuffer() },
  gif: { fit: "fit", make: (picture) => picture.gif().toBuffer() },
  svg: {
    fit: "fit",
    make: async () =>
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><style>.a{fill:rgb(31,95,191)}.b{fill:rgb(242,169,0);opacity:.8}</style><rect class="a" width="400" height="300"/><circle class="b" cx="200" cy="150" r="110"/><rect x="60" y="230" width="280" height="30" rx="6" style="fill:rgb(255,255,255)"/></svg>`,
      ),
  },
  jpg: {
    fit: "crop",
    filters: { exposure: 0.35, contrast: 0.25, saturation: -0.6 },
    make: (picture) => picture.jpeg().toBuffer(),
  },
}

async function sampleAssets() {
  const { samplePictures } = await packageBuild(repo, "@airdesign/taste", "testing/sample-pictures.js")
  const assets = new Map(Object.entries(samplePictures).map(([file, asset]) => [asset, path.join(fixtures, file)]))
  const sharp = createRequire(path.join(repo, "apps/api/package.json"))("sharp")
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-parity-pictures-"))
  for (const [kind, { make }] of Object.entries(decodedKinds)) {
    const file = path.join(folder, `decoded.${kind}`)
    fs.writeFileSync(file, await make(sharp(path.join(fixtures, "rock-breakwater.jpg")).resize(640)))
    assets.set(`decoded-${kind}`, file)
  }
  return assets
}

function decodedScene() {
  const node = (id, x, y, fill) => ({
    id,
    type: "shape",
    box: { x, y, w: 860, h: 470, rotation: 0, flipH: false, flipV: false },
    opacity: 1,
    fills: [fill],
    strokes: [],
    stroke: null,
    radius: [0, 0, 0, 0],
    effects: [],
    geometry: null,
    text: null,
    clip: false,
    mask: false,
    children: [],
  })
  const nodes = Object.entries(decodedKinds).map(([kind, { fit, filters }], at) =>
    node(`decoded-${kind}`, 70 + (at % 2) * 920, 50 + Math.floor(at / 2) * 520, {
      kind: "image",
      asset: `decoded-${kind}`,
      fit,
      ...(filters === undefined ? {} : { filters }),
      opacity: 1,
    }),
  )
  return { name: "decoded-pictures", size: { w: 1920, h: 1080 }, nodes, background: [] }
}

export function sliced(names, slice) {
  if (slice === undefined) return () => true
  const [turn, parts] = slice.split("/").map(Number)
  if (!Number.isInteger(turn) || !Number.isInteger(parts) || parts < 1)
    throw new Error(`--slice takes <run>/<parts>, not ${slice}`)
  return (name) => names.indexOf(name) % parts === turn % parts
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

export function facesOf(nodes) {
  const faces = new Map()
  const walk = (node) => {
    for (const line of node.text?.lines ?? [])
      for (const run of [...line.runs, ...(line.label === undefined ? [] : [line.label.run])])
        if (run.face !== undefined) faces.set(run.face.family, run.face)
    node.children.forEach(walk)
  }
  nodes.forEach(walk)
  return faces
}

export const servedFile = (face) => {
  const url = decodeURIComponent(face.family.slice("airdesign-face-".length))
  const query = new URL(url, "http://parity.invalid").searchParams
  return { url, family: query.get("family"), file: query.get("file") }
}

export async function fontSource() {
  await import("../../apps/api/src/source-hooks.ts")
  const { FontSource } = await import("../../apps/api/src/platform/font-source.ts")
  const fonts = new FontSource(fontShelf(shelfFolder))
  return {
    fonts,
    bytes: async (face) => {
      const { family, file } = servedFile(face)
      const bytes = await fonts.file(family, file)
      if (bytes === undefined) throw new Error(`No served font file ${file} in ${family}`)
      return new Uint8Array(bytes)
    },
  }
}

export async function scenes(only, fonts, keep = () => true) {
  const taste = await packageBuild(repo, "@airdesign/taste")
  const doom = await packageBuild(repo, "@airdesign/doom")
  const { sampleOf } = await packageBuild(repo, "@airdesign/taste", "testing/samples.js")
  const { laidOut } = await packageBuild(repo, "@airdesign/taste", "catalog/laid-out.js")
  const { effectScenes } = await packageBuild(repo, "@airdesign/pdf", "testing/effect-scenes.js")
  const { loadMeasure } = await import("../../apps/api/src/platform/bake-measure.ts")
  const { theme } = taste.styles[1]
  const size = taste.formats[0].size
  const list = []
  for (const { name } of taste
    .blocks()
    .filter((block) => (only.length === 0 || only.includes(block.name)) && keep(block.name))) {
    const tree = taste.block(name, sampleOf(name), { theme, size })
    const { doom: fold, slides } = laidOut(name, tree, { theme, size })
    let nodes = []
    const measured = await loadMeasure(
      fonts,
      fold,
      (measure) => {
        nodes = doom.resolveSlide(fold, slides[0], measure) ?? []
      },
      () => false,
    )
    if (measured === "fonts") throw new Error(`The fonts of ${name} could not be loaded`)
    list.push({ name, size, nodes, background: doom.slideBackground(fold, slides[0]) })
  }
  const samples = [...effectScenes(), decodedScene()].filter(({ name }) => only.length === 0 || only.includes(name))
  return [...list, ...samples]
}

export async function browserPictures(list, fonts, assets) {
  const { SlidePaint, loadIcon } = await packageBuild(repo, "@airdesign/render")
  await Promise.all([...iconNames(list.flatMap(({ nodes }) => nodes))].map(loadIcon))
  const urls = new Map(
    [...assets].map(([asset, file]) => [
      asset,
      `data:${mimes[path.extname(file)] ?? "image/jpeg"};base64,${fs.readFileSync(file).toString("base64")}`,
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
    const origin = "http://parity.invalid"
    const faces = [...new Map(list.flatMap(({ nodes }) => [...facesOf(nodes)])).values()]
    const files = new Map(faces.map((face) => [servedFile(face).url, face]))
    await page.route(`${origin}/**`, async (route) => {
      const url = route.request().url().slice(origin.length)
      const face = files.get(url)
      if (face === undefined)
        return route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><body style="margin:0;background:white">',
        })
      return route.fulfill({ contentType: "font/ttf", body: Buffer.from(await fonts.bytes(face)) })
    })
    await page.goto(`${origin}/`)
    await page.evaluate(
      async (faces) => {
        for (const { family, style, url } of faces)
          document.fonts.add(await new FontFace(family, `url("${url}")`, { style, weight: "1 1000" }).load())
      },
      faces.map((face) => ({ family: face.family, style: face.style, url: servedFile(face).url })),
    )
    const pictures = []
    for (const scene of list) {
      const html = renderToStaticMarkup(createElement(SlidePaint, { ...scene, width, assetUrl }))
      const used = [...urls.values()].filter((url) => html.includes(url))
      await page.evaluate(
        async ({ markup, sources }) => {
          document.body.innerHTML = markup
          await Promise.all(sources.map((source) => Object.assign(new Image(), { src: source }).decode()))
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        },
        { markup: html, sources: used },
      )
      pictures.push(PNG.sync.read(await page.locator("[data-slide-paint]").screenshot()))
    }
    return pictures
  } finally {
    await browser.close()
  }
}

export async function pdfPictures(list, fonts, assets) {
  const { writePdf, loadSubsetter } = await packageBuild(repo, "@airdesign/pdf")
  const { decodePicture } = await import("../../apps/api/src/picture/picture-decode.ts")
  const { paintedIcon } = await packageBuild(repo, "@airdesign/render")
  const { size } = list[0]
  if (list.some((scene) => scene.size.w !== size.w || scene.size.h !== size.h))
    throw new Error("Every parity scene must share one slide size, since they go into one PDF.")
  const wasm = fs.readFileSync(createRequire(import.meta.url).resolve("harfbuzzjs/dist/harfbuzz-subset.wasm"))
  const subsetter = await loadSubsetter(wasm)
  const files = new Map()
  const font = (face) => {
    const key = servedFile(face).url
    if (!files.has(key)) files.set(key, fonts.bytes(face))
    return files.get(key)
  }
  await Promise.all([...new Map(list.flatMap(({ nodes }) => [...facesOf(nodes)])).values()].map(font))
  const require = createRequire(path.join(repo, "apps/web/package.json"))
  const pdfjs = await import(require.resolve("pdfjs-dist/legacy/build/pdf.mjs"))
  const drawn = async (doc, number, scale, background) => {
    const page = await doc.getPage(number)
    const viewport = page.getViewport({ scale: scale / 0.75 })
    const { canvas, context } = doc.canvasFactory.create(Math.round(viewport.width), Math.round(viewport.height))
    await page.render({ canvasContext: context, viewport, canvas, background }).promise
    return canvas
  }
  const opened = (pdf) => pdfjs.getDocument({ data: pdf.slice(), verbosity: 0 }).promise
  const raster = async (pdf, _size, scale) => {
    const canvas = await drawn(await opened(pdf), 1, scale, "transparent")
    const { width, height } = canvas
    const { data } = canvas.getContext("2d").getImageData(0, 0, width, height)
    return { width, height, rgba: new Uint8Array(data) }
  }
  const started = performance.now()
  const bytes = await writePdf({
    title: "Taste kit parity",
    size,
    slides: list.map(({ name, nodes, background }) => ({ id: name, name, nodes, background })),
    asset: async (asset) => (assets.has(asset) ? new Uint8Array(fs.readFileSync(assets.get(asset))) : undefined),
    decode: decodePicture,
    raster,
    icon: paintedIcon,
    font,
    subsetter,
    link: () => undefined,
  })
  const wrote = performance.now() - started
  const doc = await opened(bytes)
  const pictures = []
  for (let number = 1; number <= doc.numPages; number += 1)
    pictures.push(PNG.sync.read((await drawn(doc, number, width / size.w, "white")).toBuffer("image/png")))
  return { pictures, bytes, wrote }
}

async function main() {
  const args = process.argv.slice(2)
  const only = args.filter((arg) => !arg.startsWith("--"))
  const slice = args.find((arg) => arg.startsWith("--slice="))?.slice("--slice=".length)
  const out = path.join(os.tmpdir(), "pdf-parity")
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  const fonts = await fontSource()
  const taste = await packageBuild(repo, "@airdesign/taste")
  const list = await scenes(
    only,
    fonts.fonts,
    sliced(
      taste.blocks().map(({ name }) => name),
      slice,
    ),
  )
  const assets = await sampleAssets()
  const painted = await browserPictures(list, fonts, assets)
  const written = await pdfPictures(list, fonts, assets)
  fs.writeFileSync(path.join(out, "kit.pdf"), written.bytes)
  const scores = list.map(({ name }, at) => {
    const { off, diff } = difference(painted[at], written.pictures[at])
    return { name, off, picture: () => sideBySide([painted[at], written.pictures[at], diff]) }
  })
  scores.sort((a, b) => b.off - a.off)
  for (const score of scores.slice(0, 12)) fs.writeFileSync(path.join(out, `${score.name}.png`), score.picture())
  const over = scores.filter(({ name, off }) => off > (browserDrift[name]?.limit ?? blockLimit))
  console.log(
    `${String(list.length)} blocks and effect samples${slice === undefined ? "" : ` (every effect sample and part ${slice} of the blocks)`}, one PDF of ${String(written.bytes.length)} B written in ${written.wrote.toFixed(0)} ms; pixels whose 3x3 mean is off by more than ${String(blurTolerance)}/255 and that lie more than ${String(pixelTolerance)}/255 outside the other picture's 3x3 range, at most ${String(blockLimit)} such pixels per block`,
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
