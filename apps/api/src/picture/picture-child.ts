import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

import * as doom from "@airdesign/doom"
import { loadSubsetter, writePdf } from "@airdesign/pdf"
import { createCanvas } from "@napi-rs/canvas"

import { loadMeasure } from "../platform/bake-measure.js"
import { decodePicture } from "./picture-decode.js"
import type { Asked, FromPainter, Made, PaintJob, ToPainter } from "./picture-wire.js"

const require = createRequire(import.meta.url)
const memoryBytes = Number(process.argv[2]) * 1_048_576

setInterval(() => {
  if (process.memoryUsage.rss() > memoryBytes) process.kill(process.pid, "SIGKILL")
}, 25)
const send = (message: FromPainter) => process.send?.(message)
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

const fontFiles = new Map<string, Promise<Uint8Array>>()

function fontBytes(face: doom.ResolvedFace): Promise<Uint8Array> {
  const url = decodeURIComponent(face.family.slice("airdesign-face-".length))
  let held = fontFiles.get(url)
  if (held === undefined) {
    const query = new URL(url, "http://served.invalid").searchParams
    held = fonts.file(query.get("family") ?? "", query.get("file") ?? "").then((bytes) => {
      if (bytes === undefined) throw new Error("font")
      return new Uint8Array(bytes)
    })
    fontFiles.set(url, held)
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

const qualities = [85, 60] as const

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

async function paint(job: PaintJob): Promise<Made> {
  const { pdfjs, subsetter } = await loaded()
  if (job.fold !== undefined) held = doom.readFold(job.fold)
  const fold = held
  if (fold === undefined) throw new Error("fold")
  const slide = job.slide as doom.NodeId
  let nodes: readonly doom.Resolved[] = []
  const measured = await loadMeasure(
    fonts,
    fold,
    (measure) => {
      nodes = doom.resolveSlide(fold, slide, measure) ?? []
    },
    () => false,
  )
  if (measured === "fonts") return { failure: "fonts" }
  const { size } = doom.deckOf(fold)
  const pdf = await writePdf({
    title: "",
    size,
    slides: [
      { id: slide, name: "", nodes: seen(nodes, size.w / job.width), background: doom.slideBackground(fold, slide) },
    ],
    asset: (name) => ask<Uint8Array | undefined>({ kind: "asset", name }),
    icon: paintedIcon,
    decode: decodePicture,
    font: fontBytes,
    subsetter,
    link: () => undefined,
  })
  const task = pdfjs.getDocument({ data: pdf, verbosity: 0, useSystemFonts: false })
  try {
    const page = await (await task.promise).getPage(1)
    const { width, height } = job
    const viewport = page.getViewport({ scale: width / (size.w * 0.75) })
    const canvas = createCanvas(width, height)
    const context = canvas.getContext("2d")
    context.fillStyle = "white"
    context.fillRect(0, 0, width, height)
    await page.render({ canvasContext: context as never, canvas: canvas as never, viewport, background: "white" })
      .promise
    for (const quality of qualities) {
      const data = canvas.toBuffer("image/jpeg", quality).toString("base64")
      if (data.length <= job.bytes) return { data }
    }
    return { failure: "bytes" }
  } finally {
    await task.destroy()
  }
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
  const { id } = message.job
  paint(message.job).then(
    (made) => send({ done: id, made }),
    () => send({ done: id, made: { failure: "failed" } }),
  )
})
