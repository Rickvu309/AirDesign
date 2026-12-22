import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, rebuildOf } from "./catalog/index.js"
import { lineProblems } from "./line-problems.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./variables/index.js"
import { multiAgentSystemPoster } from "./blocks/explain/multi-agent-system/testing/poster-sample.js"
import { ragPipelinePoster } from "./blocks/explain/rag-pipeline/testing/poster-sample.js"
import { formats } from "./variables/index.js"
import { notedDraw } from "./testing/noted-draw.js"

const [wide, standard] = formats
const measure = doom.measureWith({})
type Sample = {
  readonly elements: readonly Record<string, string>[]
  readonly links: readonly {
    readonly from: string
    readonly to: string
    readonly says: string
    readonly over: string
  }[]
}

function laid(name: string, props: Readonly<Record<string, unknown>>, theme = styles[0]!.theme) {
  const deck = { theme, size: wide!.size }
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  const slide = grown.slides[0]!
  return { grown, slide, layers: doom.resolveSlide(grown.doom, slide, measure) }
}

const formOf = ({ grown, slide }: ReturnType<typeof laid>) =>
  doom.propOf(doom.childrenOf(grown.doom, slide)[0]!, "origin")?.form

const namesOf = ({ grown }: ReturnType<typeof laid>) =>
  [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "name") ?? "")

const textsOf = ({ grown }: ReturnType<typeof laid>) =>
  [...grown.doom.nodes.values()].flatMap((node) => {
    const chars = doom.propOf(node, "text")?.chars
    return chars === undefined ? [] : [chars.replaceAll("\u00a0", " ").replaceAll("\n", " ")]
  })

const cases = [
  {
    name: "rag-pipeline",
    poster: ragPipelinePoster as Sample,
    bigger: (sample: Sample) => ({
      ...sample,
      elements: [
        ...sample.elements,
        { name: "Audit app", layer: "Archive", lane: "Index", type: "App", technology: "Amplify", does: "Shows logs" },
      ],
    }),
    split: /6 layers are more than the 5.*split the system over two slides/,
  },
  {
    name: "multi-agent-system",
    poster: multiAgentSystemPoster as Sample,
    bigger: (sample: Sample) => ({
      ...sample,
      elements: [
        ...sample.elements,
        { name: "Route planner", layer: "Routes", type: "Agent", technology: "Gemini", does: "" },
      ],
      links: [
        ...sample.links,
        { from: "Planning lead", to: "Route planner", says: "Requests routes", over: "Agent2Agent" },
        { from: "Route planner", to: "Planning lead", says: "Returns routes", over: "Agent2Agent" },
      ],
    }),
    split: /Split it by orchestration scenario or specialist group/,
  },
] as const

for (const { name, poster, bigger, split } of cases)
  describe(`${name} poster`, () => {
    for (const { id, theme } of styles)
      it(`draws the poster sample in ${id} with no layout or line problem and no text under 24 px`, () => {
        const drawn = laid(name, poster, theme)
        expect(formOf(drawn)).toBe("poster")
        expect(doom.slideLayoutProblems(drawn.grown.doom, drawn.slide, drawn.layers, measure, problemRules)).toEqual([])
        expect(lineProblems(drawn.grown.doom, drawn.layers)).toEqual([])
        const sizesOf = (layer: doom.Resolved): readonly number[] => [
          ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
          ...layer.children.flatMap(sizesOf),
        ]
        expect(Math.min(...drawn.layers.flatMap(sizesOf))).toBeGreaterThanOrEqual(24)
        expect(drawn.layers[0]!.box.w).toBeLessThanOrEqual(1760)
        expect(drawn.layers[0]!.box.h).toBeLessThanOrEqual(880)
      })

    it("draws no crossing line, no step number and no Steps list", () => {
      const drawn = laid(name, poster)
      const crossings = lineProblems(drawn.grown.doom, drawn.layers, "slide").filter(
        (problem) => problem.code === "line-crossing",
      )
      expect(crossings).toEqual([])
      expect(namesOf(drawn).filter((each) => / step \d+$|^Step \d+|^Steps$|^Key/.test(each))).toEqual([])
    })

    it("writes each link's says and over beside its own route", () => {
      const drawn = laid(name, poster)
      const words = textsOf(drawn).join("\n")
      for (const { says, over } of poster.links) {
        expect(words, says).toContain(says)
        expect(words, over).toContain(over)
      }
    })

    it("keeps the slide for the default sample and notes a poster-sized system at size slide", () => {
      expect(formOf(laid(name, {}))).toBeUndefined()
      expect(formOf(laid(name, { size: "poster" }))).toBe("poster")
      const small = notedDraw(name, { ...poster, size: "slide" })
      expect(small.notes).toContainEqual(expect.objectContaining({ code: "block-count" }))
      expect(small.refused).toBeDefined()
    })

    it("notes a system larger than the poster and says how to split it", () => {
      expect(notedDraw(name, bigger(poster)).notes).toContainEqual(
        expect.objectContaining({ code: "block-count", note: expect.stringMatching(split) }),
      )
    })

    it("rebuilds in another style exactly as a fresh placement draws it", () => {
      const [first, second] = styles
      const deck = { theme: second!.theme, size: wide!.size }
      const was = block(name, poster, { theme: first!.theme, size: wide!.size })
      const { origin } = was.props as { readonly origin: Parameters<typeof rebuildOf>[0] }
      const paint = (tree: ReturnType<typeof block>) => {
        const grown = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
        const strip = (layer: doom.Resolved): unknown => ({
          ...layer,
          id: undefined,
          children: layer.children.map(strip),
        })
        return JSON.stringify(doom.resolveSlide(grown.doom, grown.slides[0]!, measure).map(strip))
      }
      expect(paint(rebuildOf(origin, {}, { ...deck, room: {} }).next)).toBe(paint(block(name, poster, deck)))
    })

    it("refuses the poster on a 4:3 slide", () => {
      expect(() => block(name, poster, { theme: styles[0]!.theme, size: standard!.size })).toThrow(
        /poster needs a wide slide/,
      )
    })
  })
