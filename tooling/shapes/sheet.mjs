import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"
import { pathToFileURL } from "node:url"

await import("../../apps/api/src/source-hooks.ts")
const { shape, shapes } = await import("@airdesign/taste")

const usage = `pnpm shape-sheet [--category <name>] [--only <kind,kind>] [--variants] [--from <file.ts>] [--out <folder>] [--cell <px>]

Draws every registered shape, or one category, into sheet.svg and sheet.png with its kind under each cell.
--variants adds a row per shape: each choice, each flag flipped, and each number at its lowest and highest.
--from reads the shapes a family file exports before it is registered.`

const ink = "black"
const colors = { ink, paper: "white", tone: ink, shade: ink }
const alpha = { ink: 1, paper: 1, tone: 0.3, shade: 0.6 }

export function variantsOf(found) {
  const cases = [{ label: found.kind, values: {} }]
  for (const [name, param] of Object.entries(found.params)) {
    if (param.kind === "choice")
      for (const value of param.values.filter((each) => each !== param.default))
        cases.push({ label: `${name} ${value}`, values: { [name]: value } })
    if (param.kind === "flag") cases.push({ label: `${name} ${!param.default}`, values: { [name]: !param.default } })
    if (param.kind === "number")
      for (const value of [param.min, param.max].filter((each) => each !== param.default))
        cases.push({ label: `${name} ${value}`, values: { [name]: value } })
  }
  return cases
}

export function boundsOf(strokes) {
  const numbers = strokes.flatMap((stroke) => stroke.d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [])
  const xs = numbers.filter((_, at) => at % 2 === 0)
  const ys = numbers.filter((_, at) => at % 2 === 1)
  const pad = Math.max(0, ...strokes.map((stroke) => (stroke.stroke ? (stroke.width ?? 1) / 2 : 0)))
  return {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    w: Math.max(...xs) - Math.min(...xs) + pad * 2,
    h: Math.max(...ys) - Math.min(...ys) + pad * 2,
  }
}

export function cellsOf({ category, only, variants, from }) {
  const listed = shapes("", category, Infinity, from).filter((each) => !only || only.includes(each.kind))
  return listed.map((found) =>
    (variants ? variantsOf(found) : [{ label: found.kind, values: {} }]).map(({ label, values }) => {
      const drawn = shape({ kind: found.kind, at: [0, 0], size: 100, ...values }, from)
      if ("note" in drawn) throw new Error(`${found.kind} ${label}: ${drawn.note}`)
      const strokes = drawn.strokes.map((s) => (s.width === undefined ? s : { ...s, width: s.width * drawn.scale }))
      return { label, strokes }
    }),
  )
}

function svgOf(rows, cell, across) {
  const label = 18
  const flat = rows.flat()
  const lines = across ? Math.ceil(flat.length / across) : rows.length
  const columns = across ?? Math.max(...rows.map((row) => row.length))
  const placed = across
    ? flat.map((item, at) => ({ item, column: at % across, line: Math.floor(at / across) }))
    : rows.flatMap((row, line) => row.map((item, column) => ({ item, column, line })))
  const parts = placed.map(({ item, column, line }) => {
    const box = boundsOf(item.strokes)
    const room = cell * 0.8
    const scale = room / Math.max(box.w, box.h, 1e-6)
    const x = column * cell + (cell - box.w * scale) / 2 - box.x * scale
    const y = line * (cell + label) + (cell - box.h * scale) / 2 - box.y * scale
    const paths = item.strokes.map((stroke) => {
      const fill = stroke.fill ?? (stroke.stroke ? undefined : "ink")
      const attrs = [
        `d="${stroke.d}"`,
        `fill="${fill ? colors[fill] : "none"}"`,
        fill ? `fill-opacity="${alpha[fill]}"` : "",
        stroke.stroke
          ? `stroke="${colors[stroke.stroke]}" stroke-opacity="${alpha[stroke.stroke]}" stroke-width="${stroke.width ?? 1}" stroke-linecap="round" stroke-linejoin="round"`
          : "",
      ]
      return `<path ${attrs.filter(Boolean).join(" ")}/>`
    })
    const text = `<text x="${column * cell + cell / 2}" y="${line * (cell + label) + cell + 12}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="12" fill="dimgray">${item.label}</text>`
    return `<g transform="translate(${x} ${y}) scale(${scale})">${paths.join("")}</g>${text}`
  })
  const width = columns * cell
  const height = lines * (cell + label)
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="white"/>${parts.join("")}</svg>`,
    width,
    height,
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      category: { type: "string" },
      only: { type: "string" },
      variants: { type: "boolean", default: false },
      from: { type: "string" },
      out: { type: "string", default: "." },
      cell: { type: "string", default: "180" },
      help: { type: "boolean", default: false },
    },
  })
  if (values.help) return console.log(usage)
  const from = values.from ? (await import(pathToFileURL(path.resolve(values.from)).href)).shapes : undefined
  const rows = cellsOf({ ...values, only: values.only?.split(","), from })
  if (!rows.length) throw new Error("No shape matches. Run with --help.")
  const { svg } = svgOf(rows, Number(values.cell), values.variants ? undefined : 8)
  mkdirSync(values.out, { recursive: true })
  const svgFile = path.join(values.out, "sheet.svg")
  writeFileSync(svgFile, svg)
  const { createCanvas, loadImage } = await import("@napi-rs/canvas")
  const image = await loadImage(Buffer.from(svg))
  const canvas = createCanvas(image.width, image.height)
  canvas.getContext("2d").drawImage(image, 0, 0)
  const pngFile = path.join(values.out, "sheet.png")
  writeFileSync(pngFile, await canvas.encode("png"))
  console.log(`${rows.flat().length} cells: ${svgFile} ${pngFile}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main()
