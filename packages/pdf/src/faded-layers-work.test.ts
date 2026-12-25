import type * as doom from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"
import { blueHex, redHex } from "./testing/colors-art.js"
import { box, deck, input, node, openPdf, show, solid } from "./testing/read-pdf.js"
import { writePdf } from "./write-pdf.js"

const wave = { kind: "path", d: "M0 0C5 10 15 10 20 0L20 20L0 20Z" } as const
const line = { weight: 2, align: "center", dash: "solid" } as const
const sweep: doom.ResolvedPaint = {
  kind: "gradient",
  shape: "linear",
  angle: 0,
  stops: [
    { at: 0, color: redHex },
    { at: 1, color: blueHex },
  ],
  opacity: 1,
}

async function pagesOfCanvas(count: number, look: Partial<doom.Resolved>) {
  const nodes = Array.from({ length: count }, (_, at) =>
    node(`n${String(at)}`, { box: box((at * 37) % 380, (at * 53) % 180, 20, 20), geometry: wave, ...look }),
  )
  const doc = await openPdf(await writePdf(input([{ nodes }])))
  const page = await doc.getPage(1)
  const viewport = page.getViewport({ scale: 1 / 0.75 })
  const factory = doc.canvasFactory as { create: (w: number, h: number) => { canvas: unknown; context: unknown } }
  const { canvas, context } = factory.create(viewport.width, viewport.height)
  const made = vi.spyOn(factory, "create")
  await page.render({ canvasContext: context, viewport, canvas } as never).promise
  return made.mock.calls.reduce((sum, [w, h]) => sum + w * h, 0) / (deck.w * deck.h)
}

describe("the work a drawing of many faded layers asks of a PDF reader", () => {
  it("paints each faded layer on a canvas of its own size, not the page's", async () => {
    const faded = { fills: [solid(redHex)], strokes: [solid(blueHex)], stroke: line, opacity: 0.5 }
    expect(await pagesOfCanvas(100, faded)).toBeLessThan(5)
  })

  it("fades a blurred layer without a canvas of the page's size", async () => {
    const soft = { fills: [solid(redHex)], effects: [{ kind: "layerBlur", radius: 4 }], opacity: 0.5 } as const
    expect(await pagesOfCanvas(100, soft)).toBeLessThan(10)
  })

  it("masks each gradient stroke on a canvas of its own size, not the page's", async () => {
    expect(await pagesOfCanvas(100, { strokes: [sweep], stroke: line })).toBeLessThan(120)
  })

  it("keeps the art of a faded layer that runs past its box, flipped or not", async () => {
    const past = (flipH: boolean) =>
      node("past", {
        box: { ...box(190, 80, 20, 20), flipH },
        geometry: { kind: "path", d: "M0 0L100 0L100 20L0 20Z" },
        strokes: [solid(redHex)],
        stroke: { ...line, weight: 10 },
        opacity: 0.5,
      })
    const edges = async (flipH: boolean) => {
      const { at } = await show([past(flipH)])
      return [at(186, 90), at(213, 90), at(294, 90), at(105, 90)].map(([, green]) => green < 200)
    }
    expect(await edges(false)).toEqual([true, false, true, false])
    expect(await edges(true)).toEqual([false, true, false, true])
  })
})
