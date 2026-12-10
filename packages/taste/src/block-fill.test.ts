import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import fills from "../files/blocks/fill.json" with { type: "json" }
import { block, blocks, formats, rebuildOf, styles } from "./index.js"

const estimate = doom.measureWith({})
const { size } = formats[0]!
const theme = styles.find((style) => style.id === "consulting")!.theme
const most = 0.75
const scale = new Set(Object.values(theme.textStyles).map(({ size: own }) => own))

function stepped(own: readonly number[], grown: readonly number[]) {
  expect(grown).toHaveLength(own.length)
  grown.forEach((size, at) => {
    expect(size).toBeGreaterThanOrEqual(own[at]!)
    expect(size).toBeLessThanOrEqual(own[at]! + 0.5)
    if (size !== own[at]) expect(scale.has(size)).toBe(true)
  })
}

type Room = { readonly w?: number; readonly h?: number }

function drawn(name: string, room: Room = {}) {
  const tree = block(name, {}, { theme, size, room })
  const props = tree.props as doom.Props
  const placed = { ...tree, props: { ...props, box: { ...props.box, x: 0, y: 0 } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const sizes: number[] = []
  const walk = (node: doom.Resolved) => {
    const run = node.text?.lines.flatMap((line) => line.runs).find((each) => each.text.trim() !== "")
    if (run !== undefined) sizes.push(run.size)
    node.children.forEach(walk)
  }
  walk(root!)
  return { tree, root: root!, sizes }
}

const body = { w: 1680, h: 680 }

describe("a block fills the box it is given", () => {
  it.each(["takeaways", "options-table", "risk-register", "tiers", "pros-and-cons", "card-grid"])(
    "%s grows its rows or cards to the box, its words on the deck's own sizes",
    (name) => {
      const own = drawn(name)
      const full = drawn(name, body)
      expect(own.root.box.h).toBeLessThan(body.h)
      expect(full.root.box.h).toBe(body.h)
      stepped(own.sizes, full.sizes)
    },
  )

  it.each(["issue-tree", "org-chart", "process-flow", "the-ask", "question", "timeline"])(
    "%s grows to at most its stop and centres in the box",
    (name) => {
      const own = drawn(name)
      const full = drawn(name, body)
      expect(full.root.box.h).toBe(body.h)
      stepped(own.sizes, full.sizes)
      const inner = full.root.children.map((child) => child.box.y)
      const top = Math.min(...inner)
      const lowest = Math.max(...full.root.children.map((child) => child.box.y + child.box.h))
      expect(Math.abs(top - (body.h - lowest))).toBeLessThanOrEqual(1)
    },
  )

  it("gives a card's spare height to its picture and keeps the card's words right under it", () => {
    const own = drawn("card-grid").root.children.at(-1)!.children
    drawn("card-grid", body)
      .root.children.at(-1)!
      .children.forEach((card, at) => {
        const [picture, words] = card.children
        const [ownPicture, ownWords] = own[at]!.children
        expect(picture!.box.h).toBeGreaterThan(ownPicture!.box.h)
        expect(words!.box.y).toBe(picture!.box.y + picture!.box.h)
        expect(card.box.h - words!.box.y - words!.box.h).toBeCloseTo(
          own[at]!.box.h - ownWords!.box.y - ownWords!.box.h,
          0,
        )
      })
  })

  it("grows each row of a list to at most three quarters more", () => {
    const own = drawn("takeaways").root.children
    const tall = drawn("takeaways", { w: 1680, h: 2_000 }).root
    tall.children.forEach((row, at) => {
      expect(row.box.h).toBeLessThanOrEqual(own[at]!.box.h * (1 + most) + 1)
    })
    expect(tall.box.h).toBe(2_000)
  })

  it.each(["takeaways", "the-ask", "card-grid"])(
    "%s draws the same when a deck stores a zoom value, since no zoom is read",
    (name) => {
      const values = { "layout.fill.zoom": 2 }
      expect(
        doom.sameValue(
          block(name, {}, { theme, size, room: body, values }),
          block(name, {}, { theme, size, room: body }),
        ),
      ).toBe(true)
    },
  )

  it.each(fills.keep)("%s is one painted card, so it keeps its own height", (name) => {
    expect(drawn(name, body).root.box.h).toBe(drawn(name).root.box.h)
  })

  it("redraws at the same box to the same drawing, so a redraw is no hand edit", () => {
    const tree = block("takeaways", {}, { theme, size, room: body })
    const { origin } = tree.props as doom.Props
    const { base, next } = rebuildOf(origin, {}, { theme, size, room: body }) as { base: unknown; next: unknown }
    expect(doom.sameValue(base, next)).toBe(true)
    expect(doom.sameValue(next, tree)).toBe(true)
  })

  it("redraws a block saved at its own height at that height when its data changes", () => {
    const saved = drawn("takeaways")
    const { origin } = saved.tree.props as doom.Props
    const room = { w: 1680, h: saved.root.box.h }
    const { next } = rebuildOf(origin, { marker: "number" }, { theme, size, room }) as { next: doom.TreeNode }
    expect((next.props as doom.Props).sizing.h).toBe("hug")
  })

  it("names each block in at most one list, and only blocks in the kit", () => {
    const kit = new Set(blocks().map(({ name }) => name))
    const listed = [...fills.grow, ...fills.centre, ...fills.keep]
    expect(fills.keepType.filter((name) => !kit.has(name))).toEqual([])
    expect(listed.filter((name) => !kit.has(name))).toEqual([])
    expect(new Set(listed).size).toBe(listed.length)
  })
})
