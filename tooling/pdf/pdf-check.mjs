import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { PNG } from "pngjs"
import { cardinalityFaults, differences, measure, parityFaults } from "../../tests/browser/path-parity-score.ts"
import { iconFaults } from "../../tests/browser/icon-paint-score.ts"
import {
  brandCoverPdf,
  brandCoverSlide,
  connectorLabelPages,
  connectorLabelPdf,
  foundLogoBoxes,
  foundLogoPdf,
  iconPages,
  iconPdf,
  logoBoxes,
  logoLayoutPdf,
  logoLayouts,
  logoLayoutSlide,
  logoPdf,
  pathParityCanvas,
  pathParityPdf,
  sampleDeckLines,
  sampleDeckPdf,
  tintPdf,
  tintSlide,
  tintStyles,
} from "./pdf-sample.mjs"

const poppler = (name, args) => execFileSync(name, args, { encoding: "latin1" })

export function infoOf(text) {
  const pages = Number(/^Pages:\s+(\d+)/m.exec(text)?.[1])
  const size = /^Page size:\s+([\d.]+) x ([\d.]+) pts/m.exec(text)
  return { pages, width: Number(size?.[1]), height: Number(size?.[2]) }
}

export function fontsOf(text) {
  return text
    .split("\n")
    .slice(2)
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const columns = line.trim().split(/\s+/)
      return { name: columns[0], embedded: columns.at(-5) === "yes", unicode: columns.at(-3) === "yes" }
    })
}

function pixmap(ppm) {
  const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.subarray(0, 64).toString("latin1"))
  if (header === null) throw new Error("pdftoppm did not write a P6 picture")
  const width = Number(header[1])
  const body = ppm.subarray(header[0].length)
  const inked = (x, y) => {
    const at = (y * width + x) * 3
    return (body[at] ?? 255) + (body[at + 1] ?? 255) + (body[at + 2] ?? 255) < 600
  }
  return { width, height: Number(header[2]), inked }
}

export function inkReach(ppm) {
  const { width, height, inked } = pixmap(ppm)
  const row = Math.floor(height / 2)
  let reach = 0
  for (let x = 0; x < width; x += 1) if (inked(x, row)) reach = x + 1
  return reach / width
}

export function logoFaults(ppm, boxes) {
  const { width, height, inked } = pixmap(ppm)
  return boxes.flatMap((box, index) => {
    const name = `logo ${String(index + 1)}`
    const left = Math.round(box.x * width)
    const top = Math.round(box.y * height)
    const right = Math.round((box.x + box.w) * width)
    const bottom = Math.round((box.y + box.h) * height)
    let ink = 0
    let reach = { left: right, top: bottom, right: left, bottom: top }
    for (let y = top; y < bottom; y += 1)
      for (let x = left; x < right; x += 1) {
        if (!inked(x, y)) continue
        ink += 1
        reach = {
          left: Math.min(reach.left, x),
          top: Math.min(reach.top, y),
          right: Math.max(reach.right, x + 1),
          bottom: Math.max(reach.bottom, y + 1),
        }
      }
    if (ink < (right - left) * (bottom - top) * 0.05) return [`${name} prints blank`]
    const across = reach.right - reach.left
    const down = reach.bottom - reach.top
    const shape = across / down
    const faults = []
    if (Math.abs(shape / box.ratio - 1) > 0.12)
      faults.push(`${name} prints ${shape.toFixed(2)}:1, not its own ${String(box.ratio)}:1, so it is cut or stretched`)
    if (across < (right - left) * 0.9 && down < (bottom - top) * 0.9) faults.push(`${name} prints smaller than its box`)
    return faults
  })
}

const rgbOf = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))
const hexOf = (rgb) => `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`

function labOf([r, g, b]) {
  const linear = (channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)]
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29)
  const x = f((lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047)
  const y = f(lr * 0.2126 + lg * 0.7152 + lb * 0.0722)
  const z = f((lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

const deltaE = (one, other) => {
  const [a, b] = [labOf(one), labOf(other)]
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

export function tintFaults(ppm, slide) {
  const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.subarray(0, 64).toString("latin1"))
  if (header === null) throw new Error("pdftoppm did not write a P6 picture")
  const width = Number(header[1])
  const height = Number(header[2])
  const body = ppm.subarray(header[0].length)
  const back = rgbOf(slide.background)
  return slide.boxes.flatMap((box, index) => {
    const name = `logo ${String(index + 1)}`
    const ink = rgbOf(box.ink)
    const strong = []
    let area = 0
    let reach = { left: width, top: height, right: 0, bottom: 0 }
    for (let y = Math.round(box.y * height); y < Math.round((box.y + box.h) * height); y += 1)
      for (let x = Math.round(box.x * width); x < Math.round((box.x + box.w) * width); x += 1) {
        area += 1
        const at = (y * width + x) * 3
        const color = [body[at], body[at + 1], body[at + 2]]
        if (deltaE(color, back) <= 10) continue
        strong.push(color)
        reach = {
          left: Math.min(reach.left, x),
          top: Math.min(reach.top, y),
          right: Math.max(reach.right, x + 1),
          bottom: Math.max(reach.bottom, y + 1),
        }
      }
    if (strong.length < area * 0.02) return [`${name} prints blank`]
    const median = [0, 1, 2].map(
      (channel) => strong.map((color) => color[channel]).sort((a, b) => a - b)[strong.length >> 1],
    )
    const shape = (reach.right - reach.left) / (reach.bottom - reach.top)
    return [
      ...(deltaE(median, ink) > 3 ? [`${name} prints ${hexOf(median)}, not its recolor ${box.ink}`] : []),
      ...(box.ratio !== undefined && Math.abs(shape / box.ratio - 1) > 0.12
        ? [`${name} prints ${shape.toFixed(2)}:1, not its own ${String(box.ratio)}:1, so it is cut or stretched`]
        : []),
    ]
  })
}

export function pdfFaults({ info, fonts, text, lines, reach }) {
  const faults = []
  if (info.pages !== lines.pages) faults.push(`${String(info.pages)} pages, expected ${String(lines.pages)}`)
  if (Math.abs(info.width / info.height - 16 / 9) > 0.001)
    faults.push(`page is ${String(info.width)} x ${String(info.height)} pt, not 16:9`)
  if (fonts.length === 0) faults.push("no fonts in the file, so its text is not text")
  for (const font of fonts) {
    if (!font.embedded) faults.push(`font ${font.name} is not embedded`)
    if (!font.unicode) faults.push(`font ${font.name} has no Unicode map, so its text cannot be copied`)
  }
  const flat = text.replace(/\s+/g, " ")
  for (const line of lines.lines) {
    if (line !== "" && !flat.includes(line.replace(/\s+/g, " ")))
      faults.push(`text "${line}" cannot be read from the file`)
  }
  if (reach < 0.99) faults.push(`slide 1 paints ${String(Math.round(reach * 100))}% of the page width`)
  return faults
}

const darkAt = (png, x, y) => {
  const at = (Math.round(y) * png.width + Math.round(x)) * 4
  return png.data[at] + png.data[at + 1] + png.data[at + 2] < 600
}

const colourAt = (png, x, y) => {
  const at = (Math.round(y) * png.width + Math.round(x)) * 4
  return [png.data[at], png.data[at + 1], png.data[at + 2]]
}

const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

function crossings(route, plate) {
  const center = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }
  const inside = ({ x, y }) => x > plate.x && x < plate.x + plate.w && y > plate.y && y < plate.y + plate.h
  const found = []
  for (const [at, to] of route.slice(1).entries()) {
    const from = route[at]
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (length === 0) continue
    const step = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    for (let walked = 0; walked < length; walked += 0.25) {
      const here = { x: from.x + step.x * walked, y: from.y + step.y * walked }
      const next = { x: here.x + step.x * 0.25, y: here.y + step.y * 0.25 }
      if (inside(here) !== inside(next))
        found.push({ at: inside(here) ? next : here, out: inside(here) ? step : { x: -step.x, y: -step.y } })
    }
  }
  return { center, found }
}

export function connectorLabelFaults(png, page) {
  const background = colourAt(png, 2, 2)
  const onCard = (point) => page.cards.some((card) => meets({ x: point.x - 2, y: point.y - 2, w: 4, h: 4 }, card))
  return page.labels.flatMap(({ name, plate, route }) => {
    const faults = []
    const where = `${page.name}: ${name}`
    for (const card of page.cards) if (meets(plate, card)) faults.push(`${where} sits on a card`)
    let letters = 0
    for (let y = Math.ceil(plate.y + 2); y < plate.y + plate.h - 2; y += 1)
      for (let x = Math.ceil(plate.x + 2); x < plate.x + plate.w - 2; x += 1) if (darkAt(png, x, y)) letters += 1
    if (letters < 10) faults.push(`${where} prints no words`)
    const corners = [
      [plate.x + 1, plate.y + 1],
      [plate.x + plate.w - 1, plate.y + 1],
      [plate.x + 1, plate.y + plate.h - 1],
      [plate.x + plate.w - 1, plate.y + plate.h - 1],
    ]
    if (corners.some(([x, y]) => apart(colourAt(png, x, y), background) > 24))
      faults.push(`${where} prints its plate on something other than the slide`)
    const { found } = crossings(route, plate)
    if (found.length < 2) faults.push(`${where} is not on its connector`)
    for (const { at, out } of found) {
      const beyond = { x: at.x + out.x * 3, y: at.y + out.y * 3 }
      const within = { x: at.x - out.x * 2, y: at.y - out.y * 2 }
      const stroke = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => darkAt(png, beyond.x + dx, beyond.y + dy)))
      if (!stroke && !onCard(beyond)) faults.push(`${where}: its connector stops short of the plate`)
      if (darkAt(png, within.x, within.y)) faults.push(`${where}: its connector runs into the plate`)
    }
    return faults
  })
}

export function connectorLabelPdfFaults(pages, scratch) {
  return pages.flatMap((page, at) => {
    const raster = path.join(scratch, `connectors-${String(at + 1)}`)
    const number = String(at + 1)
    poppler("pdftoppm", [
      "-f",
      number,
      "-l",
      number,
      "-scale-to-x",
      "1920",
      "-scale-to-y",
      "1080",
      "-png",
      "-singlefile",
      connectorLabelPdf,
      raster,
    ])
    return connectorLabelFaults(PNG.sync.read(fs.readFileSync(`${raster}.png`)), page)
  })
}

export function iconPdfFaults(pages, scratch) {
  return Object.entries(pages).flatMap(([style, page]) => {
    const raster = path.join(scratch, `icons-${style}`)
    poppler("pdftoppm", ["-scale-to-x", "1920", "-scale-to-y", "1080", "-png", "-singlefile", iconPdf(style), raster])
    return iconFaults(`PDF on ${style}`, PNG.sync.read(fs.readFileSync(`${raster}.png`)), page)
  })
}

export function pathParityPdfFaults(canvasFile, pdfFile, scratch) {
  const canvas = PNG.sync.read(fs.readFileSync(canvasFile))
  const raster = path.join(scratch, "path-parity")
  poppler("pdftoppm", [
    "-scale-to-x",
    String(canvas.width),
    "-scale-to-y",
    String(canvas.height),
    "-png",
    "-singlefile",
    pdfFile,
    raster,
  ])
  const printed = PNG.sync.read(fs.readFileSync(`${raster}.png`))
  const wanted = measure(canvas)
  return [
    ...parityFaults("PDF", measure(printed), wanted, differences(printed, canvas)),
    ...cardinalityFaults("PDF", printed),
  ]
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.argv.includes("--no-export")) {
    for (const stale of [
      sampleDeckPdf,
      sampleDeckLines,
      pathParityPdf,
      pathParityCanvas,
      logoPdf,
      logoBoxes,
      foundLogoPdf,
      foundLogoBoxes,
      ...tintStyles.flatMap((style) => [tintPdf(style), tintSlide(style)]),
      ...Object.keys(logoLayouts).flatMap((layout) => [logoLayoutPdf(layout), logoLayoutSlide(layout)]),
      brandCoverPdf,
      brandCoverSlide,
      iconPages,
      iconPdf("technical"),
      iconPdf("midnight"),
      connectorLabelPdf,
      connectorLabelPages,
    ])
      fs.rmSync(stale, { force: true })
    execFileSync(
      "pnpm",
      [
        "test:browser",
        "tests/browser/export-pdf.spec.ts",
        "tests/browser/path-parity.spec.ts",
        "tests/browser/editor-logo.spec.ts",
        "tests/browser/editor-logo-find.spec.ts",
        "tests/browser/editor-logo-recolor.spec.ts",
        "tests/browser/editor-logo-layouts.spec.ts",
        "tests/browser/editor-brand-cover.spec.ts",
        "tests/browser/editor-tech-icons.spec.ts",
        "tests/browser/connector-labels.spec.ts",
        "--grep",
        "@pdf",
        "--workers=1",
      ],
      { stdio: "inherit" },
    )
  }
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-check-"))
  poppler("pdftoppm", ["-r", "24", "-f", "1", "-l", "1", "-singlefile", sampleDeckPdf, path.join(scratch, "first")])
  const faults = pdfFaults({
    info: infoOf(poppler("pdfinfo", [sampleDeckPdf])),
    fonts: fontsOf(poppler("pdffonts", [sampleDeckPdf])),
    text: poppler("pdftotext", [sampleDeckPdf, "-"]),
    lines: JSON.parse(fs.readFileSync(sampleDeckLines, "utf8")),
    reach: inkReach(fs.readFileSync(path.join(scratch, "first.ppm"))),
  })
  faults.push(...pathParityPdfFaults(pathParityCanvas, pathParityPdf, scratch))
  poppler("pdftoppm", ["-r", "72", "-f", "1", "-l", "1", "-singlefile", logoPdf, path.join(scratch, "logos")])
  faults.push(
    ...logoFaults(fs.readFileSync(path.join(scratch, "logos.ppm")), JSON.parse(fs.readFileSync(logoBoxes, "utf8"))),
  )
  poppler("pdftoppm", ["-r", "72", "-f", "1", "-l", "1", "-singlefile", foundLogoPdf, path.join(scratch, "found")])
  faults.push(
    ...logoFaults(
      fs.readFileSync(path.join(scratch, "found.ppm")),
      JSON.parse(fs.readFileSync(foundLogoBoxes, "utf8")),
    ).map((fault) => `found by brand: ${fault}`),
  )
  for (const style of tintStyles) {
    poppler("pdftoppm", ["-r", "72", "-f", "1", "-l", "1", "-singlefile", tintPdf(style), path.join(scratch, style)])
    const slide = JSON.parse(fs.readFileSync(tintSlide(style), "utf8"))
    faults.push(
      ...tintFaults(fs.readFileSync(path.join(scratch, `${style}.ppm`)), slide).map((fault) => `${style}: ${fault}`),
    )
  }
  for (const [layout, style] of Object.entries(logoLayouts)) {
    const raster = path.join(scratch, `logo-${layout}`)
    poppler("pdftoppm", ["-r", "144", "-f", "1", "-l", "1", "-singlefile", logoLayoutPdf(layout), raster])
    const slide = JSON.parse(fs.readFileSync(logoLayoutSlide(layout), "utf8"))
    faults.push(
      ...tintFaults(fs.readFileSync(`${raster}.ppm`), slide).map((fault) => `${layout} on ${style}: ${fault}`),
    )
  }
  const cover = path.join(scratch, "brand-cover")
  poppler("pdftoppm", ["-r", "72", "-f", "1", "-l", "1", "-singlefile", brandCoverPdf, cover])
  faults.push(
    ...tintFaults(fs.readFileSync(`${cover}.ppm`), JSON.parse(fs.readFileSync(brandCoverSlide, "utf8")))
      .map((fault) => fault.replace("logo 2", "the accent bar").replace("its recolor", "its colour"))
      .map((fault) => `branded cover: ${fault}`),
  )
  faults.push(...iconPdfFaults(JSON.parse(fs.readFileSync(iconPages, "utf8")), scratch))
  faults.push(...connectorLabelPdfFaults(JSON.parse(fs.readFileSync(connectorLabelPages, "utf8")), scratch))
  fs.rmSync(scratch, { recursive: true, force: true })
  if (faults.length > 0) {
    console.error(["The PDF export is wrong:", ...faults.map((fault) => `- ${fault}`)].join("\n"))
    process.exit(1)
  }
  console.log(
    "The sample deck's PDF has every slide on a 16:9 page, embedded fonts and readable text, the wedges, rings, polylines and dashes of the path scene paint as they do on the canvas, each SVG and WebP logo and each logo found by brand prints whole in its box, a recolored logo prints in its template colour on consulting and midnight, an agent's partner wall on consulting and logo strip on midnight print every logo whole, in its own ratio and in text2, a branded cover prints its logo in the brand's colour and its accent bar in the readable brand accent, the 30 corpus icons print in their own colours and in accent1 on a light and a dark style, and every connector label in the six Corpus 2 diagrams prints its words on a plate cut into its own connector, clear of every card.",
  )
}
