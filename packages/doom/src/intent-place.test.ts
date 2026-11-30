import { describe, expect, it } from "vitest"
import type { Intent } from "./intent-read.js"
import { build, lastChild, started } from "./testing/agent-fixtures.js"
import { propOf } from "./doom-walk.js"
import { type TreeNode, doomFromTree } from "./doom-tree.js"
import { contentAreaOf } from "./intent-place.js"
import { measureWith } from "./measure.js"
import { solveLayout } from "./solve-layout.js"
import { block, column, spot } from "./testing/doom-fixtures-art.js"
import { defaults, placement } from "./testing/placement-rules.js"
import { testTheme } from "./testing/theme.js"

const slideOf = (child: TreeNode) =>
  doomFromTree({ theme: testTheme, size: { w: 1920, h: 1080 }, slides: [{ children: [child] }] })

describe("the free area of a slide", () => {
  it.each([0, 680])(
    "starts below a layer that hugs its content, at the height it lays out to and not its stored %i px",
    (stored) => {
      const top = 280
      const laid = 300
      const grown = slideOf({
        type: "frame",
        name: "hugging",
        props: { box: spot(120, top, 1680, stored), layout: column(), sizing: { w: "fixed", h: "hug" } },
        children: [block("upper", 1680, 120), block("lower", 1680, laid - 120)],
      })
      const slide = grown.slides[0]!
      const below = top + laid + defaults.gap
      expect(contentAreaOf(grown.doom, slide, placement)?.y).toBeGreaterThanOrEqual(below)
      const text = { op: "insert", kind: "text", parent: slide, text: "Next" } as Intent
      const doom = build(started(grown.doom), text)
      expect(propOf(lastChild(doom, slide), "box")!.y).toBeGreaterThanOrEqual(below)
    },
  )

  it("keeps clear of the room a slide's title holds while its words are short, and of its words once they run past it", () => {
    const titled = (chars: string) =>
      slideOf({
        type: "shape",
        name: "Title",
        props: {
          role: "title",
          box: spot(120, 80, 1680, 120),
          text: { chars, spans: [], paras: [{}], style: "title", resize: "height", alignV: "top" },
        },
      })
    const short = titled("Q3")
    expect(contentAreaOf(short.doom, short.slides[0]!, placement)?.y).toBeGreaterThanOrEqual(80 + 120 + defaults.gap)
    const long = titled("Revenue grew in every region we serve this quarter, ".repeat(4))
    const drawn = solveLayout(long.doom, long.slides[0]!, measureWith({})).get(long.ids.Title!)!
    expect(drawn.y + drawn.h).toBeGreaterThan(80 + 120)
    expect(contentAreaOf(long.doom, long.slides[0]!, placement)?.y).toBeGreaterThanOrEqual(
      drawn.y + drawn.h + defaults.gap,
    )
  })
})
