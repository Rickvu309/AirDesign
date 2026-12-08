import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, rebuildOf } from "./catalog/index.js"
import { lineProblems } from "./line-problems.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./variables/index.js"
import { multiAgentSystemPoster } from "./blocks/explain/multi-agent-system/testing/poster-sample.js"
import { ragPipelinePoster } from "./blocks/explain/rag-pipeline/testing/poster-sample.js"
import { formats } from "./variables/index.js"

const [wide, standard] = formats
const measure = doom.measureWith({})
type Sample = {
  readonly elements: readonly Record<string, string>[]
  readonly links: readonly { readonly from: string; readonly to: string; readonly says: string }[]
}

function laid(name: string, props: Readonly<Record<string, unknown>>, theme = styles[0]!.theme) {
  const deck = { theme, size: wide!.size }
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  const slide = grown.slides[0]!
  return { grown, slide, layers: doom.resolveSlide(grown.doom, slide, measure) }
}

const formOf = ({ grown, slide }: ReturnType<typeof laid>) =>
  doom.propOf(doom.childrenOf(grown.doom, slide)[0]!, "origin")?.form

const textsOf = ({ grown }: ReturnType<typeof laid>) =>
  [...grown.doom.nodes.values()].flatMap((node) => {
    const name = doom.propOf(node, "name") ?? ""
    return /^Step \d+ description$/.test(name)
      ? [(doom.propOf(node, "text")?.chars ?? "").replaceAll("\u00a0", " ")]
      : []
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
    split: /Split it into indexing and query views/,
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

    if (name === "rag-pipeline")
      it("numbers the steps in the order the links happen, with no crossing lines", () => {
        const drawn = laid(name, poster)
        expect(textsOf(drawn)).toEqual(poster.links.map(({ says }) => says))
        const crossings = lineProblems(drawn.grown.doom, drawn.layers, "slide").filter(
          (problem) => problem.code === "line-crossing",
        )
        expect(crossings).toEqual([])
      })

    it("lists each link's says as its numbered step", () => {
      expect(textsOf(laid(name, poster)).toSorted()).toEqual(poster.links.map(({ says }) => says).toSorted())
    })

    it("keeps the slide for the default sample and refuses a poster-sized system at size slide", () => {
      expect(formOf(laid(name, {}))).toBeUndefined()
      expect(formOf(laid(name, { size: "poster" }))).toBe("poster")
      expect(() => block(name, { ...poster, size: "slide" }, { theme: styles[0]!.theme, size: wide!.size })).toThrow(
        /use auto or poster/,
      )
    })

    it("refuses a system larger than the poster and says how to split it", () => {
      expect(() => block(name, bigger(poster), { theme: styles[0]!.theme, size: wide!.size })).toThrow(split)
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
