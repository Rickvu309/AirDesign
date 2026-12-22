import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, blockOf } from "./catalog/index.js"
import { styles } from "./variables/index.js"
import { notedDraw } from "./testing/noted-draw.js"
import { sampleOf } from "./testing/samples.js"
import { formats, variablesOf } from "./variables/index.js"

const forms = [
  { name: "rag-pipeline", poster: false, icons: 6 },
  { name: "agent-architecture", poster: false, icons: 5 },
  { name: "multi-agent-system", poster: false, icons: 4 },
  { name: "mlops-lifecycle", poster: false, icons: 5 },
  { name: "iot-edge", poster: false, icons: 4 },
  { name: "rag-pipeline", poster: true, icons: 9 },
  { name: "multi-agent-system", poster: true, icons: 6 },
  { name: "iot-edge", poster: true, icons: 8 },
] as const

describe("labelled stage blocks", () => {
  for (const { name, poster, icons: count } of forms)
    for (const style of styles)
      for (const { name: format, size } of poster ? formats.slice(0, 1) : formats)
        it(`${name} ${poster ? "poster" : "slide"} draws no bracket and an icon on every part in ${style.id} ${format}`, () => {
          const deck = { theme: style.theme, size }
          const input = sampleOf(name, poster ? "poster" : undefined)
          const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, input, deck)] }] })
          const slide = grown.slides[0]!
          const form = doom.propOf(doom.childrenOf(grown.doom, slide)[0]!, "origin")?.form
          expect(form === "poster").toBe(poster)
          const nodes = [...grown.doom.nodes.values()]
          const drawn = nodes.flatMap((node) => {
            const chars = doom.propOf(node, "text")?.chars
            return chars === undefined ? [] : [chars]
          })
          const icons = nodes.filter((node) => doom.propOf(node, "geometry")?.kind === "icon")
          expect(icons.length).toBeGreaterThanOrEqual(count)
          expect(drawn.length).toBeGreaterThan(0)
          expect(drawn.filter((chars) => /[[\]]/u.test(chars))).toEqual([])
        })
})

describe("agent-architecture entry stage", () => {
  const stages = (size: (typeof formats)[number]["size"]) => {
    const deck = { theme: styles[0]!.theme, size }
    const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block("agent-architecture", {}, deck)] }] })
    return [...grown.doom.nodes.values()].flatMap((node) => {
      const chars = doom.propOf(node, "text")?.chars
      return chars === undefined ? [] : [chars]
    })
  }
  it("draws the Support chat entry on a wide slide", () => {
    expect(stages(formats[0]!.size).some((chars) => chars.includes("Support chat"))).toBe(true)
  })
  it("draws three stages and no Support chat on a 4:3 slide", () => {
    const drawn = stages(formats[1]!.size)
    expect(drawn.some((chars) => chars.includes("Support chat"))).toBe(false)
    expect(drawn).not.toContain("Entry")
    expect(drawn).toContain("Inputs")
  })
  it("notes a fourth stage a brief gives on a 4:3 slide and refuses it by the px its columns need", () => {
    const given = blockOf("agent-architecture")!.props.elements!.default as readonly Record<string, string>[]
    const elements = given.map((part) => (part.type === "Channel" ? { ...part, does: "Sends web prompts" } : part))
    const drawn = notedDraw("agent-architecture", { elements }, { size: formats[1]!.size })
    expect(drawn.notes).toEqual([
      { field: "elements", code: "block-count", note: expect.stringContaining("4 layers are more than the 3") },
    ])
    expect(drawn.refused).toMatch(/^elements: .*need \d+ px/u)
  })
  it("names the memory contents the same on the card and on both links", () => {
    const text = stages(formats[0]!.size).join("\n").replace(/\s+/gu, " ")
    expect(text).toContain("Keeps order history")
    expect(text).toContain("Read order history")
    expect(text).toContain("Save order history")
    expect(text).not.toMatch(/Session notes|Keeps history/u)
  })
})

describe("rag-pipeline slide labels", () => {
  for (const style of styles)
    for (const { name: format, size } of formats)
      it(`keep each link's whole route visible beside its own label in ${style.id} ${format}`, () => {
        const run = Number(variablesOf(style.theme, size)["sizing.ragPipeline.labelRun"])
        const tree = block("rag-pipeline", {}, { theme: style.theme, size })
        const { doom: fold, slides } = doom.doomFromTree({ theme: style.theme, size, slides: [{ children: [tree] }] })
        const layers = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))
        const lines: doom.Resolved[] = []
        const walk = (layer: doom.Resolved) => {
          if (layer.geometry?.kind === "line" && layer.geometry.label !== undefined) lines.push(layer)
          layer.children?.forEach(walk)
        }
        layers.forEach(walk)
        expect(lines).toHaveLength(6)
        for (const { geometry } of lines) {
          if (geometry?.kind !== "line" || geometry.label === undefined) throw new Error("Expected a labelled line")
          const plate = geometry.label
          const { points } = geometry
          for (const [from, to] of points.slice(1).map((end, at) => [points[at]!, end] as const)) {
            const vertical = from.x === to.x
            const along = vertical ? [from.y, to.y] : [from.x, to.x]
            const across = vertical ? from.x : from.y
            const [low, high] = vertical ? [plate.x, plate.x + plate.w] : [plate.y, plate.y + plate.h]
            const [start, end] = vertical ? [plate.y, plate.y + plate.h] : [plate.x, plate.x + plate.w]
            const [a, b] = [Math.min(...along), Math.max(...along)]
            if (across <= low || across >= high || end <= a || start >= b) continue
            const least = vertical ? run : 16
            expect(start - a, "run before the plate").toBeGreaterThanOrEqual(least)
            expect(b - end, "run after the plate").toBeGreaterThanOrEqual(least)
          }
        }
      })
})
