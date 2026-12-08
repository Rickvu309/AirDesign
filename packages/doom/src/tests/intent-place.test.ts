import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/intent-read.js"
import { build, lastChild, minter, started, titledSlide } from "../testing/agent-fixtures.js"
import type { Doom } from "../model/doom.js"
import type { NodeId } from "../model/ids.js"
import { propOf } from "../model/doom-walk.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import { contentAreaOf } from "../intents/intent-place.js"
import { measureWith } from "../layout/measure.js"
import { solveLayout } from "../layout/solve-layout.js"
import { block, column, spot } from "../testing/doom-fixtures-art.js"
import { defaults, placement } from "../testing/placement-rules.js"
import { testTheme } from "../testing/theme.js"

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

describe("a layer placed with no box", () => {
  const body = { left: 120, top: 280, right: 1800, bottom: 960 }
  const untitled = () => {
    const grown = doomFromTree({ theme: testTheme, size: { w: 1920, h: 1080 }, slides: [{ children: [] }] })
    return { doom: started(grown.doom), on: grown.slides[0]! }
  }
  const placed = (doom: Doom, on: NodeId, change: Record<string, unknown>, client: string) => {
    const next = build(doom, { op: "insert", parent: on, ...change } as Intent, minter(client))
    return { doom: next, box: propOf(lastChild(next, on), "box")! }
  }
  const expectInBody = (box: { x: number; y: number; w: number; h: number }) => {
    expect(box.x).toBeGreaterThanOrEqual(body.left)
    expect(box.y).toBeGreaterThanOrEqual(body.top)
    expect(box.x + box.w).toBeLessThanOrEqual(body.right)
    expect(box.y + box.h).toBeLessThanOrEqual(body.bottom)
  }

  it.each([
    ["without a title", untitled],
    ["with a title", () => titledSlide()],
  ])("lands inside the side margin and the body region on a slide %s, and a second text below the first", (_, made) => {
    const { doom, on } = made()
    const first = placed(doom, on, { kind: "text", text: "Next steps for the team" }, "a")
    expectInBody(first.box)
    const second = placed(first.doom, on, { kind: "text", text: "Owners and dates follow" }, "b")
    expectInBody(second.box)
    expect(second.box.y).toBeGreaterThanOrEqual(first.box.y + first.box.h)
  })

  it.each([{ kind: "shape" }, { kind: "frame" }, { kind: "line" }, { kind: "icon", icon: "star" }])(
    "lands a $kind inside the side margin and the body region",
    (change) => {
      const { doom, on } = untitled()
      expectInBody(placed(doom, on, change, "a").box)
    },
  )

  it("lands a title on a slide without one at the side margin and the top edge, above the body", () => {
    const { doom, on } = untitled()
    const { box } = placed(doom, on, { kind: "text", text: "Revenue grew", textStyle: "title" }, "a")
    expect([box.x, box.y, box.w]).toEqual([body.left, 80, body.right - body.left])
  })
})
