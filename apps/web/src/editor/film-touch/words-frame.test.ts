import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { testTheme } from "@airdesign/doom/testing"
import { geometryOf, type Placed } from "@/editing/slide-geometry"
import { rebased, transformedBy, type TransformInput } from "../canvas-gestures/index"
import { spokenIn, wordsFramed } from "./words-frame"

const spot = (rotation: number) => ({ x: 200, y: 100, w: 1200, h: 300, rotation, flipH: false, flipV: false })
const paint = [{ kind: "solid", color: { var: "accent1" } }] as const

function framed(align: "left" | "center" | "right", look: Partial<doom.Props> = {}, chars = "Due today") {
  const said: doom.TreeNode = {
    type: "shape",
    name: "Said",
    props: {
      box: spot(0),
      text: { chars, spans: [], paras: [{ align }], style: "body", resize: "fixed", alignV: "top" },
      ...look,
    },
  }
  const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: [said] }] })
  const geometry = geometryOf(doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({})))
  const id = grown.ids["Said"]!
  const words = wordsFramed(geometry, new Map())
  return { was: geometry.byId.get(id)!, now: words.byId.get(id)!, view: grown.doom, slide: grown.slides[0]!, words, id }
}

function pulled({ view, words, id }: ReturnType<typeof framed>, grip: TransformInput["grip"], by: doom.Point) {
  const { corners, bounds } = words.byId.get(id)!
  const origin = grip === "rotate-bottom-right" ? corners[2] : { x: bounds.right, y: bounds.bottom }
  const at = { x: origin.x + by.x, y: origin.y + by.y }
  const { writes } = transformedBy({
    ...{ view, geometry: words, ids: [id], grip, origin, at, scale: 1, size: { w: 1920, h: 1080 } },
    ...{ keepRatio: false, fromCenter: false, snapAngle: false, snap: false },
  })
  const next = doom.viewOf(view, [{ once: "pulled", author: { kind: "person", id: "test" }, writes }])
  return doom.propOf(next.nodes.get(id), "box")!
}

const middle = ({ corners: [one, , other] }: Placed) => ({ x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 })

it("hugs bare words on the side they stand on, and keeps the frame of a filled one", () => {
  const [left, center, right] = [framed("left"), framed("center"), framed("right")].map(({ now }) => now)
  expect(left!.bounds.left).toBe(200)
  expect(left!.bounds.right).toBeLessThan(600)
  expect((center!.bounds.left + center!.bounds.right) / 2).toBeCloseTo(800, 0)
  expect(center!.node.box.w).toBe(left!.node.box.w)
  expect(Math.abs(right!.bounds.right - 1400)).toBeLessThan(1)
  expect(left!.bounds.top).toBe(100)
  expect(left!.bounds.bottom).toBeLessThan(250)
  const filled = framed("left", { fills: paint })
  expect(filled.now.bounds).toEqual(filled.was.bounds)
  const empty = framed("left", {}, "")
  expect(empty.now.bounds.left).toBe(200)
})

it("turns with a turned text", () => {
  const { was, now } = framed("left", { box: spot(90) })
  expect(now.corners[0]!.x).toBeCloseTo(was.corners[0]!.x)
  expect(now.corners[0]!.y).toBeCloseTo(was.corners[0]!.y)
  expect(now.bounds.bottom).toBeLessThan(was.bounds.bottom)
  expect(now.corners[1]!.x).toBeCloseTo(now.corners[0]!.x)
})

it("changes only the side that is pulled, and none when the text is turned", () => {
  const said = framed("left")
  const wide = said.now.node.box.w
  expect(pulled(said, "bottom", { x: 0, y: 40 })).toMatchObject({ x: 200, y: 100, w: 1200 })
  expect(pulled(said, "right", { x: 30, y: 0 })).toMatchObject({ x: 200, y: 100, w: wide + 30, h: 300 })
  const turned = pulled(said, "rotate-bottom-right", { x: -60, y: 200 })
  expect(turned).toMatchObject({ w: 1200, h: 300 })
  expect(turned.rotation).toBeGreaterThan(10)
  const after = framed("left", { box: turned })
  expect(middle(after.now).x).toBeCloseTo(middle(said.now).x, -0.5)
  expect(middle(after.now).y).toBeCloseTo(middle(said.now).y, -0.5)
})

it("still hugs the words after somebody else changed the shot during a pull", () => {
  const { view, words, slide, id, now } = framed("left")
  const other = doom.viewOf(view, [
    { once: "other", author: { kind: "person", id: "other" }, writes: [{ node: id, prop: "name", value: "Other" }] },
  ])
  const next = rebased({ view, geometry: words }, other, slide, doom.measureWith({}))
  expect(next.view).toBe(other)
  expect(next.geometry.byId.get(id)!.bounds).toEqual(now.bounds)
})

it("hugs words that change to one line longer than their box, as the video draws them", () => {
  const spokenBy = (align: "left" | "center" | "right") => {
    const box = { ...spot(0), w: 300 }
    const { view, slide, id, was } = framed(align, { box }, "Due")
    const geometry = geometryOf(doom.resolveSlide(view, slide, doom.measureWith({})))
    const text = doom.propOf(view.nodes.get(id), "text")!
    const value = { ...text, chars: "Settled long before today" }
    const said = doom.viewOf(view, [
      { once: "words", author: { kind: "person", id: "test" }, writes: [{ node: id, prop: "text", value }] },
    ])
    const spoken = spokenIn(geometry, { said: new Map([[id, id]]), view: said }, slide, doom.measureWith({}))
    return { was, now: wordsFramed(geometry, spoken).byId.get(id)! }
  }
  const [left, center, right] = [spokenBy("left"), spokenBy("center"), spokenBy("right")]
  const high = ({ bounds }: Placed) => bounds.bottom - bounds.top
  expect(high(left.now)).toBeCloseTo(high(framed("left").now), 0)
  expect(left.now.bounds.left).toBe(200)
  expect(left.now.bounds.right).toBeGreaterThan(500)
  expect(middle(center.now).x).toBeCloseTo(350, -0.5)
  expect(Math.abs(right.now.bounds.right - 500)).toBeLessThan(2)
  expect(right.now.bounds.left).toBeLessThan(200)
})
