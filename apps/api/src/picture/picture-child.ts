import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

import type { ScreenshotArea } from "@airdesign/catalog"
import { exportBaseName, pngName, pngSize, type ExportFormat } from "@airdesign/catalog/export-file"
import * as doom from "@airdesign/doom"
import { exactUrl } from "@airdesign/fonts"
import { loadSubsetter, losesColor, softLayers, writePdf } from "@airdesign/pdf"
import type { PptxSlide } from "@airdesign/pptx"
import { type Canvas, createCanvas, loadImage } from "@napi-rs/canvas"

import { loadMeasure } from "../platform/bake-measure.js"
import { decodePicture } from "./picture-decode.js"
import { opaquePng, zipParts } from "./picture-png.js"
import { areaOf, layGrid, numbersFont } from "./picture-view.js"
import type {
  Asked,
  CardJob,
  ExportJob,
  FilmJob,
  FromPainter,
  Made,
  PaintJob,
  SheetJob,
  ToPainter,
} from "./picture-wire.js"
import { foldSent, type SentFold } from "./sent-fold.js"

const require = createRequire(import.meta.url)
const memoryBytes = Number(process.argv[2]) * 1_048_576

setInterval(() => {
  if (process.memoryUsage.rss() > memoryBytes) process.kill(process.pid, "SIGKILL")
}, 25)
const send = (message: FromPainter) => process.send?.(message)
const sent = (message: FromPainter) =>
  new Promise<void>((resolve, reject) => {
    process.send?.(message, undefined, undefined, (error) => (error === null ? resolve() : reject(error)))
  })
const asked = new Map<number, { readonly resolve: (value: unknown) => void; readonly reject: (error: Error) => void }>()
let nextAsk = 0

function ask<Value>(question: Asked): Promise<Value> {
  const id = nextAsk++
  return new Promise((resolve, reject) => {
    asked.set(id, { resolve: resolve as (value: unknown) => void, reject })
    send({ ask: id, question })
  })
}

const fonts = {
  family: (name: string) =>
    ask<Awaited<ReturnType<Parameters<typeof loadMeasure>[0]["family"]>>>({ kind: "family", name }),
  file: async (name: string, file: string) => {
    const bytes = await ask<Uint8Array | undefined>({ kind: "file", name, file })
    return bytes === undefined ? undefined : Buffer.from(bytes)
  },
}

const asset = (name: string) => ask<Uint8Array | undefined>({ kind: "asset", name })

const fontFiles = new Map<string, Promise<Uint8Array>>()

function fontBytes(face: Pick<doom.ResolvedFace, "family">): Promise<Uint8Array> {
  const url = exactUrl(face.family) ?? ""
  let held = fontFiles.get(url)
  if (held === undefined) {
    const query = new URL(url, "http://served.invalid").searchParams
    held = fonts.file(query.get("family") ?? "", query.get("file") ?? "").then((bytes) => {
      if (bytes === undefined) throw new Error("font")
      return new Uint8Array(bytes)
    })
    fontFiles.set(url, held)
    held.catch(() => fontFiles.delete(url))
  }
  return held
}

const paintedIcon: Parameters<typeof writePdf>[0]["icon"] = async (name, tint) =>
  (await import("@airdesign/render/icon-nodes")).paintedIcon(name, tint)

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs")
let tools: Promise<{ readonly pdfjs: PdfJs; readonly subsetter: Awaited<ReturnType<typeof loadSubsetter>> }> | undefined

function loaded() {
  tools ??= (async () => ({
    pdfjs: await import("pdfjs-dist/legacy/build/pdf.mjs"),
    subsetter: await loadSubsetter(readFileSync(require.resolve("harfbuzzjs/dist/harfbuzz-subset.wasm"))),
  }))()
  return tools
}

const qualities = [85, 60, 40] as const

function seen(nodes: readonly doom.Resolved[], pixel: number): readonly doom.Resolved[] {
  return nodes.map((node) => {
    const children = seen(node.children, pixel)
    const weight = node.stroke?.weight ?? pixel
    if (node.stroke === null || weight >= pixel) return { ...node, children }
    return {
      ...node,
      children,
      stroke: { ...node.stroke, weight: pixel },
      strokes: node.strokes.map((paint) => ({ ...paint, opacity: (paint.opacity * weight) / pixel })),
    }
  })
}
let held: doom.Doom | undefined

type PdfInput = Parameters<typeof writePdf>[0]

function foldOf(sent: SentFold | undefined): doom.Doom {
  if (sent !== undefined) held = foldSent(sent)
  if (held === undefined) throw new Error("fold")
  return held
}

async function resolved(fold: doom.Doom, slides: readonly doom.NodeId[]) {
  let nodes: readonly (readonly doom.Resolved[])[] = []
  const measured = await loadMeasure(
    fonts,
    fold,
    (measure) => {
      nodes = slides.map((slide) => doom.resolveSlide(fold, slide, measure) ?? [])
    },
    () => false,
  )
  return measured === "fonts" ? "fonts" : nodes
}

async function inputOf(fold: doom.Doom, input: Pick<PdfInput, "title" | "slides" | "link" | "paper">) {
  const { subsetter } = await loaded()
  return {
    ...input,
    size: doom.deckOf(fold).size,
    asset,
    icon: paintedIcon,
    decode: decodePicture,
    raster,
    font: fontBytes,
    subsetter,
  }
}

const pdfOf = async (...asked: Parameters<typeof inputOf>) => writePdf(await inputOf(...asked))

async function drawn<Drawn>(
  pdf: Uint8Array,
  { x, y, w }: Pick<ScreenshotArea, "x" | "y" | "w">,
  canvas: Canvas,
  take: (canvas: Canvas, at: number) => Drawn | Promise<Drawn>,
  background = "white",
) {
  const { pdfjs } = await loaded()
  const task = pdfjs.getDocument({ data: pdf, verbosity: 0, useSystemFonts: false })
  try {
    const document = await task.promise
    const { width, height } = canvas
    const context = canvas.getContext("2d")
    const pages: Drawn[] = []
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number)
      const scale = width / w
      const viewport = page.getViewport({ scale: width / (w * 0.75), offsetX: -x * scale, offsetY: -y * scale })
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
      await page.render({ canvasContext: context as never, canvas: canvas as never, viewport, background }).promise
      pages.push(await take(canvas, number - 1))
      page.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}

const raster: PdfInput["raster"] = async (pdf, size, scale) => {
  const canvas = createCanvas(Math.round(size.w * scale), Math.round(size.h * scale))
  const { width, height } = canvas
  await drawn(pdf, { x: 0, y: 0, w: size.w }, canvas, () => undefined, "transparent")
  const { data } = canvas.getContext("2d").getImageData(0, 0, width, height)
  return { width, height, rgba: new Uint8Array(data.buffer, data.byteOffset, data.length) }
}

function fitted({ w, h }: ScreenshotArea, long: number) {
  const scale = long / Math.max(w, h)
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}

const facesOf = (nodes: readonly doom.Resolved[]): readonly doom.ResolvedFace[] =>
  nodes.flatMap(({ text, children }) => [
    ...(text?.lines ?? []).flatMap(({ runs, label }) =>
      [...runs, ...(label === undefined ? [] : [label.run])].flatMap(({ face }) => (face === undefined ? [] : [face])),
    ),
    ...facesOf(children),
  ])

async function colorFont(nodes: readonly doom.Resolved[]): Promise<boolean> {
  const faces = new Map(facesOf(nodes).map((face) => [face.family, face]))
  return (await Promise.all([...faces.values()].map(fontBytes))).some(losesColor)
}

async function paint(job: PaintJob): Promise<Made> {
  const fold = foldOf(job.fold)
  const slide = job.slide as doom.NodeId
  const nodes = await resolved(fold, [slide])
  if (nodes === "fonts") return { failure: "fonts" }
  const area = areaOf(job.view?.zoom, nodes[0] ?? [], doom.deckOf(fold).size)
  if (area === undefined) return { failure: "outside" }
  if (job.whole === true && (await colorFont(nodes[0] ?? []))) return { failure: "color font" }
  const { width, height } = job.view?.zoom === undefined ? job : fitted(area, job.width)
  const pdf = await pdfOf(fold, {
    title: "",
    slides: [
      {
        id: slide,
        name: "",
        nodes: seen(nodes[0] ?? [], area.w / width),
        background: doom.slideBackground(fold, slide),
      },
    ],
    link: () => undefined,
  })
  const [canvas] = await drawn(pdf, area, createCanvas(width, height), (each) => each)
  if (canvas !== undefined && job.view?.grid === true) layGrid(canvas, area)
  for (const quality of qualities) {
    const data = canvas?.toBuffer("image/jpeg", quality).toString("base64") ?? ""
    if (data.length <= job.bytes) return { data }
  }
  return { failure: "bytes" }
}

type Built = {
  readonly id: number
  readonly fold: doom.Doom
  readonly deck: string
  readonly product: doom.Product
  readonly slides: readonly PptxSlide[]
  readonly pdf: Pick<PdfInput, "title" | "slides" | "link">
  readonly paper: PdfInput["paper"]
  readonly numbers: readonly number[]
  readonly count: number
}

async function pngFile({ id, fold, deck, product, pdf, paper, numbers, count }: Built): Promise<Made> {
  const { size } = doom.deckOf(fold)
  const { w, h } = pngSize(size, paper)
  const zip = zipParts()
  let packing: Promise<Extract<Made, { readonly file: string }> | undefined> = Promise.resolve(undefined)
  await drawn(await pdfOf(fold, pdf), { x: 0, y: 0, w: size.w }, createCanvas(w, h), async (canvas, at) => {
    await packing
    const { data } = canvas.getContext("2d").getImageData(0, 0, w, h)
    const file = pngName(deck, product, numbers[at] ?? at + 1, count)
    packing = opaquePng({ width: w, height: h, rgba: new Uint8Array(data.buffer) }).then(async (bytes) => {
      if (numbers.length === 1) return { file, bytes }
      await sent({ part: id, bytes: zip.file(file, bytes) })
      return undefined
    })
    packing.catch(() => undefined)
  })
  return (await packing) ?? { file: `${exportBaseName(deck, product)}.zip`, bytes: zip.end() }
}

const files: Readonly<Record<ExportFormat, (built: Built) => Promise<Made>>> = {
  pdf: async ({ fold, deck, product, pdf, paper }) => ({
    file: `${exportBaseName(deck, product)}.pdf`,
    bytes: await pdfOf(fold, { ...pdf, paper }),
  }),
  png: pngFile,
  pptx: async ({ fold, deck, product, slides, pdf }) => {
    const { pptxOf, pngBytes } = await import("./picture-pptx.js")
    const soft = await softLayers(await inputOf(fold, pdf), pngBytes)
    const held = async (name: string) => soft.pictures.get(name) ?? asset(name)
    const shown = slides.map((slide, at) => ({ ...slide, nodes: soft.slides[at]?.nodes ?? slide.nodes }))
    return { file: `${exportBaseName(deck, product)}.pptx`, bytes: await pptxOf(fold, shown, held) }
  },
}

async function exported(job: ExportJob): Promise<Made> {
  const fold = foldOf(job.fold)
  const slides = job.slides as readonly doom.NodeId[]
  const nodes = await resolved(fold, slides)
  if (nodes === "fonts") return { failure: "fonts" }
  const deck = doom.deckName(fold)
  const product = doom.deckProduct(fold)
  const all = doom.slidesOf(fold).map(({ id }) => id)
  const numbers = slides.map((slide) => all.indexOf(slide) + 1)
  const painted = slides.map((id, at) => ({
    id,
    nodes: nodes[at] ?? [],
    background: doom.slideBackground(fold, id),
  }))
  const pdf = {
    title: exportBaseName(deck, product),
    slides: painted.map((slide, at) => ({ ...slide, name: fold.nodes.get(slide.id)?.name || String(numbers[at]) })),
    link: (node: string) => doom.propOf(fold.nodes.get(node as doom.NodeId), "link"),
  }
  return files[job.format]({
    id: job.id,
    fold,
    deck,
    product,
    slides: painted,
    pdf,
    paper: job.paper,
    numbers,
    count: all.length,
  })
}

const sheetLook = {
  area: 90_000,
  large: 360_000,
  together: 1_080_000,
  columns: 5,
  gap: 24,
  band: 36,
  numbers: 22,
  qualities: [80, 65, 50],
} as const

async function sheet(job: SheetJob): Promise<Made> {
  const { gap, band } = sheetLook
  const area = job.large === true ? Math.min(sheetLook.large, sheetLook.together / job.tiles.length) : sheetLook.area
  const scale = Math.sqrt(area / (job.size.w * job.size.h))
  const width = Math.max(1, Math.round(job.size.w * scale))
  const height = Math.max(1, Math.round(job.size.h * scale))
  const columns = Math.min(sheetLook.columns, job.tiles.length)
  const rows = Math.ceil(job.tiles.length / columns)
  const canvas = createCanvas(gap + columns * (width + gap), gap + rows * (band + height + gap))
  const context = canvas.getContext("2d")
  context.fillStyle = "gainsboro"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.font = numbersFont(sheetLook.numbers)
  context.textBaseline = "middle"
  context.imageSmoothingQuality = "high"
  for (const [at, tile] of job.tiles.entries()) {
    const x = gap + (at % columns) * (width + gap)
    const y = gap + Math.floor(at / columns) * (band + height + gap)
    context.fillStyle = "dimgray"
    context.fillText(String(tile.number), x, y + band / 2)
    const image =
      tile.data === undefined ? undefined : await loadImage(Buffer.from(tile.data, "base64")).catch(() => undefined)
    if (image === undefined) {
      context.fillStyle = "silver"
      context.fillRect(x, y + band, width, height)
    } else {
      const fit = Math.min(width / image.width, height / image.height)
      const [wide, high] = [image.width * fit, image.height * fit]
      context.drawImage(image, x + (width - wide) / 2, y + band + (height - high) / 2, wide, high)
    }
  }
  for (const quality of sheetLook.qualities) {
    const data = canvas.toBuffer("image/jpeg", quality).toString("base64")
    if (data.length <= job.bytes) return { data }
  }
  return { failure: "bytes" }
}

const filmOwn = {
  face: (family: string) => fontBytes({ family }),
  icon: async (name: string, tint: Parameters<typeof paintedIcon>[1]) => {
    const art = await paintedIcon(name, tint)
    return art?.kind === "line" ? { shapes: art.nodes } : undefined
  },
}

async function filmed(job: FilmJob): Promise<Made> {
  const fold = foldOf(job.fold)
  const { filmSheets, reelOf } = await import("./picture-film.js")
  const { reel, near } = reelOf(fold, job.shots)
  const nodes = await resolved(fold, near)
  if (nodes === "fonts") return { failure: "fonts" }
  const layers = new Map(near.map((slide, at) => [slide, nodes[at] ?? []]))
  return (await filmSheets(job, fold, { reel, layers }, asset, filmOwn)) ?? { failure: "bytes" }
}

async function carded(job: CardJob): Promise<Made> {
  const fold = foldOf(job.fold)
  const { filmCard, reelOf } = await import("./picture-film.js")
  const { reel } = reelOf(fold, [])
  const drawn = reel.filter((id) => job.shots.includes(id))
  const nodes = await resolved(fold, drawn)
  if (nodes === "fonts") return { failure: "fonts" }
  const layers = new Map(drawn.map((slide, at) => [slide, nodes[at] ?? []]))
  const made = await filmCard(job, fold, { reel, layers }, asset, filmOwn)
  return made === "missing" ? { failure: made } : (made ?? { failure: "bytes" })
}

process.on("disconnect", () => process.exit(0))

process.on("message", (message: ToPainter) => {
  if ("answer" in message) {
    const waiting = asked.get(message.answer)
    asked.delete(message.answer)
    if ("failed" in message) waiting?.reject(new Error("asked"))
    else waiting?.resolve(message.value)
    return
  }
  const [{ id }, made] =
    "job" in message
      ? [message.job, paint(message.job)]
      : "sheet" in message
        ? [message.sheet, sheet(message.sheet)]
        : "film" in message
          ? [message.film, filmed(message.film)]
          : "card" in message
            ? [message.card, carded(message.card)]
            : [message.export, exported(message.export)]
  made.then(
    (done) => send({ done: id, made: done }),
    () => send({ done: id, made: { failure: "failed" } }),
  )
})

send({ ready: true })
