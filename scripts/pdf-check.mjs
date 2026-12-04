import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { PNG } from "pngjs"
import { cardinalityFaults, differences, measure, parityFaults } from "../tests/browser/path-parity-score.ts"
import { logoBoxes, logoPdf, pathParityCanvas, pathParityPdf, sampleDeckLines, sampleDeckPdf } from "./pdf-sample.mjs"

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
    for (const stale of [sampleDeckPdf, sampleDeckLines, pathParityPdf, pathParityCanvas, logoPdf, logoBoxes])
      fs.rmSync(stale, { force: true })
    execFileSync(
      "pnpm",
      [
        "test:browser",
        "tests/browser/export-pdf.spec.ts",
        "tests/browser/path-parity.spec.ts",
        "tests/browser/editor-logo.spec.ts",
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
  fs.rmSync(scratch, { recursive: true, force: true })
  if (faults.length > 0) {
    console.error(["The PDF export is wrong:", ...faults.map((fault) => `- ${fault}`)].join("\n"))
    process.exit(1)
  }
  console.log(
    "The sample deck's PDF has every slide on a 16:9 page, embedded fonts and readable text, the wedges, rings, polylines and dashes of the path scene paint as they do on the canvas, and each SVG and WebP logo prints whole in its box.",
  )
}
