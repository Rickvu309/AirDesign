import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./blocks/index.js"
import { styles } from "./styles.js"
import { sampleOf } from "./testing/samples.js"
import { formats, variablesOf } from "./variables.js"

const forms = [
  { name: "rag-pipeline", poster: false, icons: 6 },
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
