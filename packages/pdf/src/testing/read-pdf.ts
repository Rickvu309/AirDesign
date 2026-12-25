import type * as doom from "@airdesign/doom"
import type { PdfInput, PdfSlide } from "../input.js"
import type { Pixels } from "../pixels.js"
import { writePdf } from "../write-pdf.js"
import { loadTestFont, testSubsetter } from "./text-fonts.js"

type Rgb = readonly [number, number, number]

export type Shown = {
  readonly bytes: Uint8Array
  readonly at: (x: number, y: number) => Rgb
}

export const deck = { w: 400, h: 200 }

export function node(id: string, look: Partial<doom.Resolved> = {}): doom.Resolved {
  return {
    id,
    type: "shape",
    box: { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false },
    opacity: 1,
    fills: [],
    strokes: [],
    stroke: null,
    radius: [0, 0, 0, 0],
    effects: [],
    geometry: null,
    text: null,
    clip: false,
    mask: false,
    children: [],
    ...look,
  }
}

export const box = (x: number, y: number, w: number, h: number) => ({
  x,
  y,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})

export const solid = (color: doom.Hex, opacity = 1): doom.ResolvedPaint => ({ kind: "solid", color, opacity })

export function input(slides: readonly Partial<PdfSlide>[], extra: Partial<PdfInput> = {}): PdfInput {
  return {
    title: "Deck",
    size: deck,
    slides: slides.map((slide, at) => ({
      id: `s${String(at)}`,
      name: `Slide ${String(at + 1)}`,
      nodes: [],
      background: [],
      ...slide,
    })),
    asset: () => Promise.resolve(undefined),
    icon: () => Promise.resolve(null),
    font: loadTestFont,
    subsetter: testSubsetter,
    raster: testRaster,
    link: () => undefined,
    ...extra,
  }
}

export async function openPdf(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  return pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
}

async function drawn(bytes: Uint8Array, scale: number, background: string): Promise<Pixels> {
  const doc = await openPdf(bytes)
  const page = await doc.getPage(1)
  const viewport = page.getViewport({ scale: scale / 0.75 })
  const [width, height] = [Math.round(viewport.width), Math.round(viewport.height)]
  const factory = doc.canvasFactory as {
    create: (
      w: number,
      h: number,
    ) => {
      canvas: unknown
      context: { getImageData: (x: number, y: number, w: number, h: number) => { data: Uint8ClampedArray } }
    }
  }
  const { canvas, context } = factory.create(width, height)
  await page.render({ canvasContext: context, viewport, canvas, background } as never).promise
  return { width, height, rgba: new Uint8Array(context.getImageData(0, 0, width, height).data) }
}

export const testRaster: PdfInput["raster"] = (pdf, _size, scale) => drawn(pdf, scale, "transparent")

export async function show(
  nodes: readonly doom.Resolved[],
  background: readonly doom.ResolvedPaint[] = [],
  extra: Partial<PdfInput> = {},
): Promise<Shown> {
  const bytes = await writePdf(input([{ nodes, background }], extra))
  const { width, rgba } = await drawn(bytes, 1, "white")
  return {
    bytes,
    at: (x, y) => {
      const at = (Math.floor(y) * width + Math.floor(x)) * 4
      return [rgba[at]!, rgba[at + 1]!, rgba[at + 2]!]
    },
  }
}
