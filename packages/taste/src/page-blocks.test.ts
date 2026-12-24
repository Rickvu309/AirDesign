import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { drawnAt, faultAt, rebuildOf, roomOfLayer } from "./catalog/index.js"
import { block, fitMeasure, newTextSize, problemRulesOf, productFormats, style, variablesOf } from "./index.js"
import { restyleSteps } from "./restyled-blocks.js"

const { theme } = style("house")!
const pages = productFormats.page
const larger = pages.filter(({ name }) => name !== "a4")
const names = ["column", "bar", "pie", "table", "two-by-two", "checklist", "stat-strip", "funnel", "gantt"]
const cases = pages.flatMap((page) => names.map((name) => ({ name, page: page.name, size: page.size })))

function placed(name: string, size: doom.ProductSize, theirs = theme) {
  const variables = variablesOf(theirs, size)
  const number = (key: string) => doom.numberVariable(variables, key)
  const [x, y] = [number("layout.margin.side"), number("layout.region.body.y")]
  const body = number("layout.region.body.h")
  const safe = problemRulesOf(size).safe
  const h = safe === undefined ? body : Math.min(body, size.h - safe.bottom - y)
  const tree = block(name, {}, { theme: theirs, size, room: { h }, free: h })
  const props = tree.props as Partial<doom.Props>
  return { ...tree, props: { ...props, box: { ...props.box!, x, y, h } } } as doom.TreeNode
}

function onPage(tree: doom.TreeNode, size: doom.ProductSize, theirs = theme) {
  const fold = doom.doomFromTree({ theme: theirs, size, slides: [{ children: [tree] }] })
  const layer = [...fold.doom.nodes.values()].find((node) => doom.propOf(node, "origin") !== undefined)!
  return { ...fold, layer, origin: doom.propOf(layer, "origin")! }
}

const sizesIn = (node: doom.Resolved): readonly number[] => [
  ...(node.text?.lines ?? []).flatMap((line) =>
    line.runs.filter((run) => run.text.trim() !== "").map((run) => run.size),
  ),
  ...node.children.flatMap(sizesIn),
]

const still = (tree: doom.TreeNode): unknown =>
  JSON.parse(
    JSON.stringify({ ...tree, props: { ...tree.props, box: undefined, hand: undefined } }, (_, value: unknown) =>
      typeof value === "function" ? (value as (ids: object) => unknown)(new Proxy({}, { get: (_, id) => id })) : value,
    ),
  )

describe("a ready-made block on a page", () => {
  it.each(cases)("keeps the page rules with $name on $page", ({ name, size }) => {
    const { doom: fold, slides } = onPage(placed(name, size), size)
    const laid = doom.resolveSlide(fold, slides[0]!, fitMeasure)
    const found = doom.slideLayoutProblems(fold, slides[0]!, laid, fitMeasure, problemRulesOf(size))
    expect(found.map(({ code }) => code)).toEqual([])
    expect(Math.min(...laid.flatMap(sizesIn))).toBeGreaterThanOrEqual(problemRulesOf(size).readable)
  })

  it.each(cases)("draws $name on $page the same again, so no part reads as a change by hand", ({ name, size }) => {
    const tree = placed(name, size)
    const { layer, origin } = onPage(tree, size)
    expect(still(drawnAt(origin, { theme, size }, roomOfLayer(layer)).tree)).toEqual(still(tree))
  })

  it("draws lines, gaps and marks larger with the words", () => {
    const { size } = pages.find(({ name }) => name === "poster")!
    const deck = block("checklist", {}, { theme, size: { w: 1920, h: 1080, product: "deck" } })
    const gapsOf = (tree: doom.TreeNode): readonly number[] => {
      const { layout } = tree.props as Partial<doom.Props>
      return [
        ...(layout !== undefined && "gap" in layout ? [layout.gap] : []),
        ...(tree.children ?? []).flatMap(gapsOf),
      ]
    }
    const most = (tree: doom.TreeNode) => Math.max(...gapsOf(tree))
    expect(most(placed("checklist", size))).toBeGreaterThan(most(deck))
  })

  it.each([
    ["poster", 144],
    ["square", 96],
  ])("keeps a headline figure as large as it can be on %s", (name, most) => {
    const { size } = pages.find((page) => page.name === name)!
    const { doom: fold, slides } = onPage(placed("stat-strip", size), size)
    expect(Math.max(...doom.resolveSlide(fold, slides[0]!, fitMeasure).flatMap(sizesIn))).toBe(most)
  })

  it.each(["queue-workers", "mlops-lifecycle", "streaming-pipeline", "iot-edge", "rag-pipeline"])(
    "keeps the size of %s on a poster when a property is set, however heavy it is to draw",
    (name) => {
      const { size } = pages.find((page) => page.name === "poster")!
      const tree = placed(name, size)
      const { layer, origin } = onPage(tree, size)
      const { base, next } = rebuildOf(origin, {}, { theme, size, room: roomOfLayer(layer) })
      expect(still(base)).toEqual(still(tree))
      expect(still(next)).toEqual(still(tree))
    },
  )

  it.each([
    ["stat-strip", { w: 1000, h: 1000 }],
    ["table", { w: 1200, h: 1200 }],
    ["checklist", { w: 2000, h: 2000 }],
    ["pie", { w: 2828, h: 2000 }],
  ])("keeps the words of %s at or over the smallest size on a page of its own size", (name, { w, h }) => {
    const size = { w, h, product: "page" as const }
    const { doom: fold, slides } = onPage(placed(name, size), size)
    const laid = doom.resolveSlide(fold, slides[0]!, fitMeasure)
    const found = doom.slideLayoutProblems(fold, slides[0]!, laid, fitMeasure, problemRulesOf(size))
    expect(found.map(({ code }) => code)).toEqual([])
    expect(Math.min(...laid.flatMap(sizesIn))).toBeGreaterThanOrEqual(problemRulesOf(size).readable)
  })

  it("keeps step numbers readable when a box makes a diagram take its smallest scale", () => {
    const { size } = pages.find((page) => page.name === "poster")!
    const tree = block("auth-flow", {}, { theme, size, room: { w: 1512, h: 1955 } })
    const { doom: fold, slides } = onPage(tree, size)
    const sizes = doom.resolveSlide(fold, slides[0]!, fitMeasure).flatMap(sizesIn)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(problemRulesOf(size).readable)
  })

  it.each(larger)("fits a narrower box on $name by drawing smaller before it refuses", ({ size }) => {
    const { origin } = onPage(placed("table", size), size)
    const { w, h } = { w: Math.round(size.w * 0.8), h: Math.round(size.h * 0.6) }
    expect(faultAt(origin, { theme, size }, { w, h })).toBeUndefined()
    expect(faultAt(origin, { theme, size }, { w: 120, h: 60 })).toBeDefined()
  })

  it.each(larger)("takes a new style on $name and leaves the same style alone", ({ size }) => {
    const { doom: fold } = onPage(placed("table", size), size)
    expect([...restyleSteps(fold, { theme, size })].filter(Boolean)).toEqual([])
    const other = style("neutral")!.theme
    const [step] = [...restyleSteps(fold, { theme: other, size })].filter(Boolean)
    expect(still(step!.next)).toEqual(still(placed("table", size, other)))
  })
})

describe("new text on a page", () => {
  it.each([
    ["a4", undefined],
    ["poster", 56],
    ["square", 40],
    ["portrait", 40],
    ["story", 40],
  ])("starts at the size people read on %s", (name, size) => {
    expect(newTextSize(theme, pages.find((page) => page.name === name)!.size)).toBe(size)
  })

  it("keeps the style's own size in a deck", () => {
    expect(newTextSize(theme, { w: 1920, h: 1080, product: "deck" })).toBeUndefined()
  })
})
