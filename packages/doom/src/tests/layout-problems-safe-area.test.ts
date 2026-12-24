import { describe, expect, it } from "vitest"
import { block, label, measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { type TreeNode, doomFromTree } from "../history/index.js"
import { layoutProblems, type ProblemRules } from "../findings/index.js"

const size = { w: 1080, h: 1920, product: "page" as const }
const open: ProblemRules = { onHeight: 1920, readable: 1 }
const rules: ProblemRules = { ...open, safe: { top: 270, bottom: 380 } }
const room = { top: 270, bottom: 1540 }
const filled = { fills: [{ kind: "solid", color: { var: "accent1" } }] }
const pictured = { fills: [{ kind: "image", asset: "photo", fit: "fill" }] }

function found(children: readonly TreeNode[], by = rules) {
  const grown = doomFromTree({ theme: plainTheme, size, slides: [{ children }] })
  return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, measure, by) }
}

const words = (y: number, props: object = {}) => label("words", "aaaa", { box: spot(100, y, 200, 30), ...props })
const shape = (y: number, h: number, props: object = {}) =>
  block("shape", 200, h, { box: spot(100, y, 200, h), ...filled, ...props })
const frame = (box: ReturnType<typeof spot>, children: readonly TreeNode[], props: object = {}): TreeNode => ({
  type: "frame",
  name: "holder",
  props: { box, ...props },
  children,
})
const whole = spot(0, 0, size.w, size.h)

describe("safe areas: what a page draws where the app that shows it lays its own controls", () => {
  it.each([
    ["top", 100, 105, 125],
    ["bottom", 1700, 1705, 1725],
  ])("names words in the %s band, by where their ink sits", (_, y, top, bottom) => {
    const { ids, problems } = found([words(y)])
    expect(problems).toEqual([{ code: "safe-area", node: ids.words, top, bottom, backdrop: false, room }])
  })

  it("leaves alone words and shapes that fill the safe room to its edges", () => {
    expect(found([words(400), shape(270, 1270, { box: spot(400, 270, 200, 1270) })]).problems).toEqual([])
  })

  it.each([
    ["picture over the whole page", whole, pictured],
    ["fill over the whole page", whole, filled],
    ["fill that bleeds off the top", spot(0, 0, 1080, 600), filled],
    ["fill that bleeds off the bottom", spot(0, 1200, 1080, 720), filled],
  ])("leaves alone a %s", (_, box, paint) => {
    expect(found([block("back", box.w, box.h, { box, ...paint })]).problems).toEqual([])
  })

  it.each([
    ["top", 40],
    ["bottom", 1800],
  ])("names a small shape in the %s band that stands clear of the page's edge", (_, y) => {
    const { ids, problems } = found([shape(y, 60)])
    expect(problems).toEqual([{ code: "safe-area", node: ids.shape, top: y, bottom: y + 60, backdrop: false, room }])
  })

  it("names a card once, not the words it holds", () => {
    const { ids, problems } = found([frame(spot(100, 100, 400, 100), [words(20)], filled)])
    expect(problems).toEqual([{ code: "safe-area", node: ids.holder, top: 100, bottom: 200, backdrop: false, room }])
  })

  it.each([
    ["filled", filled],
    ["empty", {}],
  ])("names the layer in the band, not the %s full page frame that holds it", (_, paint) => {
    const { ids, problems } = found([frame(whole, [words(100), shape(600, 100)], paint)])
    expect(problems).toEqual([{ code: "safe-area", node: ids.words, top: 105, bottom: 125, backdrop: false, room }])
  })

  it.each([
    ["hidden words", words(100, { hidden: true })],
    ["words at no opacity", words(100, { opacity: 0 })],
    ["a hidden shape", shape(100, 60, { hidden: true })],
    ["words in a frame at no opacity", frame(whole, [words(100)], { opacity: 0 })],
    ["a frame that paints nothing", frame(spot(100, 100, 400, 100), [])],
  ])("leaves alone %s", (_, layer) => {
    expect(found([layer]).problems).toEqual([])
  })

  it("names words that run past both ends of the safe room", () => {
    const tall = label("words", Array.from({ length: 50 }, () => "aaaa").join("\n"), { box: spot(100, 200, 200, 1600) })
    const { ids, problems } = found([tall])
    expect(problems).toEqual([expect.objectContaining({ code: "safe-area", node: ids.words })])
    expect(problems[0]).toMatchObject({ top: expect.any(Number), room })
  })

  it("takes a wordless layer that runs past both ends as a background", () => {
    expect(found([shape(40, 1840)]).problems).toEqual([])
  })

  it.each([
    ["fills the page", whole, "top"],
    ["bleeds off the top", spot(0, 0, 1080, 400), "center"],
    ["bleeds off the bottom", spot(0, 1520, 1080, 400), "center"],
    ["runs past both ends", spot(100, 40, 800, 1840), "bottom"],
  ] as const)("names the words of a shape that %s as words on a backdrop", (_, box, alignV) => {
    const { ids, problems } = found([label("back", "aaaa", { box, ...filled }, { alignV, resize: "fixed" })])
    expect(problems).toEqual([expect.objectContaining({ code: "safe-area", node: ids.back, backdrop: true })])
  })

  it("names an upright line that ends in a band", () => {
    const { ids, problems } = found([shape(100, 200, { box: spot(100, 100, 0, 200) })])
    expect(problems).toEqual([{ code: "safe-area", node: ids.shape, top: 100, bottom: 300, backdrop: false, room }])
  })

  it("judges what a clipping frame shows, not what it cuts off", () => {
    const photo = shape(400, 1300)
    expect(found([frame(spot(0, 0, 1080, 1000), [photo], { clip: true })]).problems).toEqual([])
    expect(found([frame(spot(0, 0, 1080, 1000), [photo], { clip: false })]).problems).toEqual([
      expect.objectContaining({ code: "safe-area", top: 400, bottom: 1700 }),
    ])
  })

  it("judges what a mask shows of the layers it covers", () => {
    const mask = block("mask", 1080, 600, { box: spot(0, 600, 1080, 600), ...filled, mask: true })
    expect(found([mask, shape(1300, 400)]).problems).toEqual([])
    expect(found([shape(1300, 400), mask]).problems).toEqual([
      expect.objectContaining({ code: "safe-area", top: 1300, bottom: 1700 }),
    ])
  })

  it.each([
    ["above", spot(100, -400, 200, 100)],
    ["below", spot(100, 2100, 200, 100)],
    ["left of", spot(-400, 100, 200, 100)],
    ["right of", spot(1300, 100, 200, 100)],
  ])("names a layer wholly %s the page as off the slide alone", (_, box) => {
    const { ids, problems } = found([shape(0, 100, { box })])
    expect(problems).toEqual([{ code: "off-slide", node: ids.shape, past: expect.any(Number), whole: true }])
  })

  it("judges a turned layer by where its corners land", () => {
    const turned = (box: ReturnType<typeof spot>) => found([shape(0, 0, { box: { ...box, rotation: 90 } })])
    const { ids, problems } = turned(spot(100, 400, 600, 40))
    expect(problems).toEqual([{ code: "safe-area", node: ids.shape, top: 120, bottom: 720, backdrop: false, room }])
    expect(turned(spot(400, 120, 40, 600)).problems).toEqual([])
  })

  it("asks nothing where the rules give no safe room", () => {
    const layers = [words(100), shape(1800, 60)]
    expect(found(layers).problems).toHaveLength(2)
    expect(found(layers, open).problems).toEqual([])
  })
})
