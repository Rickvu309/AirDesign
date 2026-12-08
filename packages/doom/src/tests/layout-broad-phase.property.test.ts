import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { slideLayoutChecked } from "../findings/index.js"
import { doomFromTree, type TreeNode } from "../history/index.js"
import { resolveSlide } from "../layout/index.js"
import { textFromMarkdown, type NodeId } from "../model/index.js"
import { measure, plainTheme } from "../testing/doom-fixtures-art.js"

const contrasted = { onHeight: 1080, readable: 20, thinRule: 4, contrast: { min: 4.5, large: { size: 40, min: 3 } } }
const opaque = [{ kind: "solid" as const, color: { var: "text" as const } }]
const faint = [{ kind: "solid" as const, color: { var: "background2" as const }, opacity: 0.4 }]
const words = ["Revenue", "grew", "in", "every", "region", "Q3", "12%", "antidisestablishment", "a", "costs"]

type Draft = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly turn: number
  readonly look: "plain" | "opaque" | "faint" | "rule"
  readonly text: readonly number[] | null
  readonly kids: readonly Draft[]
  readonly link: readonly [number, number, "straight" | "elbow"] | null
}

const leaf = (depth: number): fc.Arbitrary<Draft> =>
  fc.record({
    x: fc.integer({ min: -40, max: 600 }),
    y: fc.integer({ min: -40, max: 400 }),
    w: fc.integer({ min: 1, max: 400 }),
    h: fc.integer({ min: 1, max: 240 }),
    turn: fc.constantFrom(0, 0, 0, 15, 90, 180, 33),
    look: fc.constantFrom("plain", "opaque", "faint", "rule"),
    text: fc.option(fc.array(fc.integer({ min: 0, max: words.length - 1 }), { minLength: 1, maxLength: 40 })),
    kids: depth > 0 ? fc.array(leaf(depth - 1), { maxLength: 4 }) : fc.constant([]),
    link: fc.option(
      fc.tuple(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 0, max: 30 }), fc.constantFrom("straight", "elbow")),
      { freq: 3 },
    ),
  }) as fc.Arbitrary<Draft>

const slideOf = fc.array(leaf(2), { minLength: 1, maxLength: 14 })

function treeOf(drafts: readonly Draft[]): TreeNode[] {
  let named = 0
  const shape = (draft: Draft): TreeNode => {
    const name = `s${String((named += 1))}`
    const looks =
      draft.look === "opaque"
        ? { fills: opaque }
        : draft.look === "faint"
          ? { fills: faint }
          : draft.look === "rule"
            ? { fills: opaque }
            : {}
    const box = {
      x: draft.x,
      y: draft.y,
      w: draft.w,
      h: draft.look === "rule" ? 2 : draft.h,
      rotation: draft.turn,
      flipH: false,
      flipV: false,
    }
    const text =
      draft.text === null ? {} : { text: textFromMarkdown(draft.text.map((at) => words[at]).join(" "), "body") }
    return draft.kids.length > 0
      ? { type: "frame", name, props: { box, ...looks }, children: draft.kids.map(shape) }
      : { type: "shape", name, props: { box, ...looks, ...text } }
  }
  const shapes = drafts.map(shape)
  const lines = drafts.flatMap((draft) =>
    draft.link === null
      ? []
      : [
          {
            type: "shape" as const,
            props: (ids: Record<string, NodeId>) => {
              const [from, to, route] = draft.link!
              const start = ids[`s${String((from % named) + 1)}`]
              const end = ids[`s${String((to % named) + 1)}`]
              return {
                geometry: {
                  kind: "line" as const,
                  start: start === undefined ? { x: draft.x, y: draft.y } : { node: start, site: "r" as const },
                  end:
                    end === undefined || end === start ? { x: draft.w, y: draft.h } : { node: end, site: "l" as const },
                  route,
                  arrows: ["none", "arrow"] as const,
                },
                strokes: opaque,
                ...(draft.text === null ? {} : { text: textFromMarkdown(words[draft.text[0]!]!, "body") }),
              }
            },
          } as TreeNode,
        ],
  )
  return [...shapes, ...lines]
}

describe("the layout check's broad phase", () => {
  it(
    "finds the same problems in the same order as comparing every pair, and its count stops it exactly",
    { timeout: 60_000 },
    () => {
      fc.assert(
        fc.property(slideOf, (drafts) => {
          const grown = doomFromTree({ theme: plainTheme, slides: [{ children: treeOf(drafts) }] })
          const slide = grown.slides[0]!
          const layers = resolveSlide(grown.doom, slide, measure)
          const near = slideLayoutChecked(grown.doom, slide, layers, measure, contrasted)
          const every = slideLayoutChecked(grown.doom, slide, layers, measure, contrasted, new Map(), {
            everyPair: true,
          })
          expect(near.problems).toEqual(every.problems)
          expect(near.work).toBeLessThanOrEqual(every.work)
          const exact = slideLayoutChecked(grown.doom, slide, layers, measure, contrasted, new Map(), {
            limit: near.work,
          })
          expect(exact).toEqual(near)
          const short = slideLayoutChecked(grown.doom, slide, layers, measure, contrasted, new Map(), {
            limit: near.work - 1,
          })
          expect(short.problems).toBe("stopped")
        }),
        { numRuns: 120 },
      )
    },
  )

  it("compares a layer whose side strokes reach past its box", () => {
    const at = (y: number, h: number) => ({ x: 0, y, w: 300, h, rotation: 0, flipH: false, flipV: false })
    const grown = doomFromTree({
      theme: plainTheme,
      slides: [
        {
          children: [
            {
              type: "shape",
              props: { box: at(30, 40), text: textFromMarkdown("Revenue grew in every region", "body") },
            },
            {
              type: "shape",
              props: {
                box: at(0, 10),
                strokes: opaque,
                stroke: { weight: 2, align: "inside", dash: "solid", sides: { t: 60 } },
              },
            },
          ],
        },
      ],
    })
    const slide = grown.slides[0]!
    const layers = resolveSlide(grown.doom, slide, measure)
    const near = slideLayoutChecked(grown.doom, slide, layers, measure, contrasted)
    const every = slideLayoutChecked(grown.doom, slide, layers, measure, contrasted, new Map(), { everyPair: true })
    expect(near.problems).toEqual(every.problems)
    expect(every.problems).toContainEqual(expect.objectContaining({ code: "overlap" }))
  })
})
