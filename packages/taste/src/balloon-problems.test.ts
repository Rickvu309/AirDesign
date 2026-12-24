import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { balloonProblems } from "./balloon-problems.js"
import { block } from "./catalog/index.js"
import { styles } from "./variables/index.js"

const theme = styles.find((style) => style.id === "consulting")!.theme
const size = { w: 840, h: 1188, product: "deck" as const }
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
const at = ({ x, y, w, h }: Rect) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

const placed = (name: string, props: object, box: Rect) => {
  const piece = block(name, props, { theme, size, room: { w: box.w, h: box.h } })
  return { ...piece, props: { ...(piece.props as object), box: at(box) } }
}
const balloon = (text: string, box: Rect, tail: readonly number[] = []) => placed("balloon", { text, tail }, box)
const reader = placed("character", { shot: "bust" }, { x: 150, y: 150, w: 300, h: 300 })

const panel = (name: string, box: Rect, children: readonly object[]) => ({
  type: "frame" as const,
  name,
  props: { box: at(box), clip: true },
  children: [
    {
      type: "shape" as const,
      name: "Mask",
      props: {
        box: at({ ...box, x: 0, y: 0 }),
        geometry: { kind: "path" as const, d: "M0 0L1 0L1 1L0 1Z" },
        mask: true,
      },
    },
    ...children,
  ],
})

const pageOf = (panels: readonly object[]) => {
  const { doom: fold } = doom.doomFromTree({ theme, size, slides: [{ children: panels as never }] })
  return { fold, slides: doom.slidesOf(fold).map(({ id }) => id) }
}
const found = (panels: readonly object[]) => {
  const { fold, slides } = pageOf(panels)
  return balloonProblems(fold, slides).map(({ code, node, says }) => ({
    code,
    name: doom.propOf(fold.nodes.get(node), "name"),
    says,
  }))
}
const named = <T extends { props: object }>(name: string, piece: T) => ({ ...piece, name })
const moveTo = (says: string) => {
  const [, x, y] = says.match(/Move it to x (-?\d{1,5}), y (-?\d{1,5})/)!
  return { x: Number(x), y: Number(y) }
}

describe("balloons on faces", () => {
  const room = { x: 0, y: 0, w: 600, h: 520 }

  it("names a balloon that sits on a face and a free spot in the same panel that clears it", () => {
    const over = { x: 220, y: 150, w: 180, h: 120 }
    const [problem, ...rest] = found([
      panel("Panel 1", room, [reader, named("Line", balloon("Anh đến muộn rồi.", over))]),
    ])
    expect(rest).toEqual([])
    expect(problem).toMatchObject({ code: "balloon-on-face", name: "Line" })
    expect(problem!.says).toMatch(/covers the face of .+Move it to x -?\d{1,5}, y -?\d{1,5}/)
    const spot = moveTo(problem!.says)
    expect(
      found([panel("Panel 1", room, [reader, named("Line", balloon("Anh đến muộn rồi.", { ...over, ...spot }))])]),
    ).toEqual([])
  })

  it("keeps quiet about a balloon beside the head whose tail stops short of the mouth", () => {
    expect(
      found([
        panel("Panel 1", room, [reader, balloon("Anh đến muộn rồi.", { x: 10, y: 10, w: 170, h: 130 }, [190, 230])]),
      ]),
    ).toEqual([])
  })
})

describe("balloons on balloons", () => {
  it("names the later balloon that covers an earlier one, with a spot clear of both", () => {
    const room = { x: 0, y: 0, w: 600, h: 520 }
    const first = named("First", balloon("Lần thứ mười rồi.", { x: 20, y: 20, w: 220, h: 140 }))
    const later = { x: 140, y: 70, w: 220, h: 140 }
    const [problem, ...rest] = found([panel("Panel 1", room, [first, named("Second", balloon("Thôi mà.", later))])])
    expect(rest).toEqual([])
    expect(problem).toMatchObject({ code: "balloon-on-balloon", name: "Second" })
    const spot = moveTo(problem!.says)
    expect(
      found([panel("Panel 1", room, [first, named("Second", balloon("Thôi mà.", { ...later, ...spot }))])]),
    ).toEqual([])
  })
})

describe("balloons in reading order", () => {
  const left = { x: 20, y: 20, w: 180, h: 110 }
  const right = { x: 220, y: 30, w: 180, h: 110 }
  const pair = (first: Rect, second: Rect) => [
    named("Asks", balloon("Ai đó?", first)),
    named("Answers", balloon("Là tôi.", second)),
  ]
  const twoPanels = (rtl: boolean, children: readonly object[]) => [
    panel("Panel 1", { x: rtl ? 430 : 0, y: 0, w: 420, h: 400 }, children),
    panel("Panel 2", { x: rtl ? 0 : 430, y: 0, w: 420, h: 400 }, []),
  ]

  it("reads right before left on a page whose panels run right to left", () => {
    expect(found(twoPanels(true, pair(right, left)))).toEqual([])
    const [problem] = found(twoPanels(true, pair(left, right)))
    expect(problem).toMatchObject({ code: "balloon-order", name: "Answers" })
    expect(problem!.says).toMatch(/right-to-left/)
  })

  it("reads left before right on a page whose panels run left to right, and names the swap", () => {
    expect(found(twoPanels(false, pair(left, right)))).toEqual([])
    const [problem, ...rest] = found(twoPanels(false, pair(right, left)))
    expect(rest).toEqual([])
    expect(problem).toMatchObject({ code: "balloon-order", name: "Answers" })
    expect(problem!.says).toMatch(/left-to-right.+Swap their places: move it to x 220, y 30 and .+ to x 20, y 20\./)
  })

  it("reads top before bottom in either direction", () => {
    const low = { x: 220, y: 240, w: 180, h: 110 }
    for (const rtl of [true, false]) {
      expect(found(twoPanels(rtl, pair(left, low)))).toEqual([])
      expect(found(twoPanels(rtl, pair(low, left))).map(({ code }) => code)).toEqual(["balloon-order"])
    }
  })

  it("keeps a moved tail on the same speaker when it names a swap", () => {
    const [problem] = found(
      twoPanels(false, [
        named("Asks", balloon("Ai đó?", right, [90, 200])),
        named("Answers", balloon("Là tôi.", left, [60, 210])),
      ]),
    )
    expect(problem!.says).toMatch(
      /move it to x 220, y 30 with tail \[-140, 200\] and .+ to x 20, y 20 with tail \[290, 210\]\./,
    )
  })
})
