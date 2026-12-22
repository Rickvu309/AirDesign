import { verticalMetrics } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

type Drawn = { id: string; layers: string[]; skipped?: { at: string; note: string }[] }

async function svgText(svg: string, options: object = {}) {
  const { run, node } = await canvas()
  const answer = await run("draw({parent, svg: " + JSON.stringify(svg) + ", ..." + JSON.stringify(options) + "})")
  const result = answer.fields.result as Drawn | undefined
  const frame = result === undefined ? undefined : doom.propOf(node(result.id), "box")
  const layers = (result?.layers ?? []).map((id) => {
    const layer = node(id)
    const box = doom.propOf(layer, "box")!
    return { layer, text: doom.propOf(layer, "text")!, box: { ...box, x: box.x + frame!.x, y: box.y + frame!.y } }
  })
  return { answer, layers, notes: (result?.skipped ?? []).map((skipped) => skipped.note) }
}

const firstBaseline = (font: string, size: number, lineHeight: number) => {
  const { ascent, descent } = verticalMetrics(font)!
  return doom.lineBaseline([{ size, ascent, descent }], size * lineHeight)
}

const svg = (body: string, view = "0 0 800 400") => `<svg viewBox="${view}">${body}</svg>`

it("draws SVG text as an editable text layer whose first baseline sits on the SVG's y", async () => {
  const { answer, layers } = await svgText(
    svg(`<text id="Title" x="40" y="100" font-family="Inter" font-size="48" fill="accent1">Hello world</text>`),
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [{ layer, text, box }] = layers as [(typeof layers)[number]]
  expect(layer).toMatchObject({ type: "shape", name: "Title" })
  expect(text).toMatchObject({
    chars: "Hello world",
    style: "body",
    spans: [{ end: 11, font: "Inter", size: 48, bold: false, color: { var: "accent1" } }],
  })
  expect(box.x).toBeCloseTo(40)
  expect(box.y).toBeCloseTo(100 - 46)
  expect(box.y).toBeCloseTo(100 - firstBaseline("Inter", 48, 1.2))
  expect(box.h).toBeCloseTo(48 * 1.2)
})

it("places Playfair Display by its own taller ascent", async () => {
  const { layers } = await svgText(
    svg(`<text x="40" y="200" font-family="'Playfair Display', serif" font-size="96">Aa</text>`),
  )
  expect(layers[0]!.text.spans[0]).toMatchObject({ font: "Playfair Display", size: 96 })
  expect(layers[0]!.box.y).toBeCloseTo(200 - firstBaseline("Playfair Display", 96, 1.2))
})

it("keeps tspans that change weight, color, style and decoration as spans of one layer", async () => {
  const { layers } = await svgText(
    svg(
      `<text x="0" y="40" font-family="Lora" font-size="32">Grow <tspan font-weight="bold" fill="accent2">fast</tspan>   and
      <tspan font-style="italic" text-decoration="underline">well</tspan></text>`,
    ),
  )
  expect(layers).toHaveLength(1)
  expect(layers[0]!.text.chars).toBe("Grow fast and well")
  expect(layers[0]!.text.spans).toEqual([
    expect.objectContaining({ end: 5, font: "Lora", bold: false }),
    expect.objectContaining({ end: 9, font: "Lora", bold: true, color: { var: "accent2" } }),
    expect.objectContaining({ end: 14, font: "Lora", bold: false }),
    expect.objectContaining({ end: 18, font: "Lora", italic: true, underline: true }),
  ])
})

it("stores catalog families, named weights and the theme font the way Doom does", async () => {
  const { layers, notes } = await svgText(
    svg(
      `<text x="0" y="40" font-family="Arial, sans-serif">Arimo</text>
      <text x="0" y="80" font-family="Inter" font-weight="500">Medium</text>
      <text x="0" y="120" font-family="Inter SemiBold">Semi</text>
      <text x="0" y="160" font-family="system-ui, sans-serif" font-weight="600">Theme</text>
      <text x="0" y="200">Plain</text>`,
    ),
  )
  const spans = layers.map(({ text }) => text.spans[0])
  expect(spans[0]).toMatchObject({ font: "Arimo", bold: false })
  expect(spans[1]).toMatchObject({ font: "Inter Medium", bold: false })
  expect(spans[2]).toMatchObject({ font: "Inter SemiBold", bold: false })
  expect(spans[3]).toMatchObject({ bold: true })
  expect(spans[3]).not.toHaveProperty("font")
  expect(spans[4]).not.toHaveProperty("font")
  expect(notes).toContain("font-weight 600 draws bold in the deck's theme font. Name a catalog family to keep it.")
})

it("refuses a font list with no family the catalog holds", async () => {
  const { answer } = await svgText(svg(`<text x="0" y="40" font-family="'Segoe UI', sans-serif">Hi</text>`))
  expect(answer.ok).toBe(false)
  expect((answer.fields as { note: string }).note).toContain(
    `"Segoe UI" in "text"[1] is not in AirDesign's font catalog, so nothing landed. Name a family the catalog holds, such as Inter, Montserrat, Lora or Playfair Display.`,
  )
})

it("holds middle and end anchors on x with a wide box aligned around them", async () => {
  const { layers } = await svgText(
    svg(
      `<text x="400" y="100" text-anchor="middle" font-family="Inter" font-size="24">Centered label</text>
      <text x="760" y="200" text-anchor="end" font-family="Inter" font-size="24">Right edge</text>`,
    ),
  )
  const [middle, end] = layers as [(typeof layers)[number], (typeof layers)[number]]
  expect(middle.text).toMatchObject({ resize: "height", wrap: "none", paras: [{ align: "center" }] })
  expect(middle.box.x + middle.box.w / 2).toBeCloseTo(400)
  expect(end.text).toMatchObject({ resize: "height", paras: [{ align: "right" }] })
  expect(end.box.x + end.box.w).toBeCloseTo(760)
  expect(middle.box.w).toBeGreaterThan(14 * 24 * 0.6)
})

it("turns tspans that return to the same x into paragraphs of one layer", async () => {
  const { layers } = await svgText(
    svg(
      `<text x="100" y="80" font-family="Inter" font-size="20"><tspan x="100" dy="0">First</tspan>
      <tspan x="100" dy="30">Second line</tspan><tspan x="100" dy="30">Third</tspan>
      <tspan x="300" dy="30">Elsewhere</tspan></text>`,
    ),
  )
  expect(layers).toHaveLength(2)
  const [lines, elsewhere] = layers as [(typeof layers)[number], (typeof layers)[number]]
  expect(lines.text.chars).toBe("First\nSecond line\nThird")
  expect(lines.text.paras).toEqual([0, 1, 2].map(() => ({ align: "left", lineHeight: 1.5 })))
  expect(lines.box.y).toBeCloseTo(80 - firstBaseline("Inter", 20, 1.5))
  expect(lines.box.h).toBeCloseTo(90)
  expect(elsewhere.text.chars).toBe("Elsewhere")
  expect(elsewhere.box.x).toBeCloseTo(300)
  expect(elsewhere.box.y).toBeCloseTo(170 - firstBaseline("Inter", 20, 1.2))
})

it("rotates text about its anchor and scales its size with the drawing", async () => {
  const { layers } = await svgText(
    svg(
      `<text x="100" y="100" transform="rotate(-90 100 100)" text-anchor="middle" font-family="Inter" font-size="12">Axis</text>`,
      "0 0 400 200",
    ),
    { box: { x: 0, y: 0, w: 800, h: 400 } },
  )
  const [{ text, box }] = layers as [(typeof layers)[number]]
  expect(text.spans[0]).toMatchObject({ size: 24 })
  expect(box.rotation).toBeCloseTo(-90)
  const along = firstBaseline("Inter", 24, 1.2) - (24 * 1.2) / 2
  expect(box.x + box.w / 2).toBeCloseTo(200 - along)
  expect(box.y + box.h / 2).toBeCloseTo(200)
})

it("shifts a middle dominant baseline by half the font's x-height", async () => {
  const { layers } = await svgText(
    svg(`<text x="40" y="100" dominant-baseline="middle" font-family="Inter" font-size="40">Mid</text>`),
  )
  const shift = (verticalMetrics("Inter")!.xHeight! * 40) / 2
  expect(layers[0]!.box.y).toBeCloseTo(100 + shift - firstBaseline("Inter", 40, 1.2))
})

it("collapses whitespace, sets tracking and fades by opacity", async () => {
  const { layers } = await svgText(
    svg(
      `<text x="0" y="40" font-family="Inter" font-size="20" letter-spacing="0.1em" opacity="0.5" fill-opacity="0.5">
        Spaced    out
      </text>`,
    ),
  )
  expect(layers[0]!.text.chars).toBe("Spaced out")
  expect(layers[0]!.text.spans[0]).toMatchObject({ tracking: 2 })
  expect(layers[0]!.layer).toMatchObject({ opacity: 0.25 })
})

it("notes what text cannot keep", async () => {
  const { layers, notes } = await svgText(
    svg(
      `<text x="0" y="40" transform="skewX(20)" font-family="Inter" stroke="text">Leaning</text>
      <text x="0" y="80" font-family="Inter" fill="none">Hidden</text>`,
    ),
  )
  expect(layers.map(({ text }) => text.chars)).toEqual(["Leaning"])
  expect(notes).toEqual(
    expect.arrayContaining([
      "Skewed text is drawn upright.",
      "Text outlines (stroke) are not drawn.",
      "Text with fill none is left out.",
    ]),
  )
})
