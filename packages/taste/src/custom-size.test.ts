import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, BlockPropertyError, formats, placementRules, startRules, style, variablesOf } from "./index.js"
import { titleOnlyWrites } from "./templates/slide-placeholders.js"

const { theme } = style("neutral")!
const sizes = [
  { name: "portrait", size: { w: 1080, h: 1920, product: "deck" }, margin: 72, body: { y: 498, w: 936, h: 1209 } },
  { name: "square", size: { w: 1080, h: 1080, product: "deck" }, margin: 72, body: { y: 280, w: 936, h: 680 } },
  { name: "small 16:9", size: { w: 1280, h: 720, product: "deck" }, margin: 80, body: { y: 187, w: 1120, h: 453 } },
  { name: "large 16:9", size: { w: 3840, h: 2160, product: "deck" }, margin: 240, body: { y: 560, w: 3360, h: 1360 } },
  { name: "banner", size: { w: 2560, h: 1080, product: "deck" }, margin: 160, body: { y: 280, w: 2240, h: 680 } },
] as const

const regions = (size: doom.ProductSize) => {
  const variables = variablesOf(theme, size)
  const number = (name: string) => doom.numberVariable(variables, name)
  return {
    margin: number("layout.margin.side"),
    title: number("layout.region.title.y"),
    source: number("layout.region.source.y"),
    body: {
      y: number("layout.region.body.y"),
      w: number("layout.region.body.w"),
      h: number("layout.region.body.h"),
    },
  }
}

function drawnAlone(name: string, size: doom.ProductSize) {
  try {
    const { box } = block(name, {}, { theme, size }).props as Partial<doom.Props>
    return box
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

describe("a deck of any size", () => {
  it.each(sizes)("takes its margin and body from its own size: $name", ({ size, margin, body }) => {
    expect(regions(size)).toMatchObject({ margin, body })
    expect(2 * margin + body.w).toBe(size.w)
  })

  it.each(sizes)("keeps the title above the body and the source below it: $name", ({ size }) => {
    const { title, body, source } = regions(size)
    expect(title).toBeLessThan(body.y)
    expect(body.y + body.h).toBeLessThan(source)
    expect(source).toBeLessThan(size.h)
  })

  it.each(sizes)("tells an agent the title line a new slide's title sits on: $name", ({ size }) => {
    const writes = titleOnlyWrites(
      doom.nodeId("p:1"),
      () => doom.nodeId("p:2"),
      size,
      startRules,
      placementRules.defaults(theme, size),
    )
    expect(writes.find(({ prop }) => prop === "box")!.value).toMatchObject({
      x: regions(size).margin,
      y: regions(size).title,
      w: regions(size).body.w,
    })
  })

  it.each(sizes)("gives no block a default size past the body: $name", ({ size, body }) => {
    const past = Object.entries(variablesOf(theme, size)).filter(([name, value]) => {
      const side = /^(?:layout\.region|sizing)\.\w+\.([wh])$/.exec(name)?.[1] as "w" | "h" | undefined
      return side !== undefined && typeof value === "number" && value > body[side]
    })
    expect(past).toEqual([])
  })

  it.each([
    ["area", sizes[2]],
    ["lesson-plan", sizes[0]],
    ["lesson-plan", sizes[1]],
    ["plan-table", sizes[2]],
    ["worked-example", sizes[1]],
  ] as const)("keeps %s inside the body or refuses it", (name, { size, body }) => {
    const box = drawnAlone(name, size) ?? { w: 0, h: 0 }
    expect(box.w).toBeLessThanOrEqual(body.w)
    expect(box.h).toBeLessThanOrEqual(body.h)
  })

  it.each(formats)("keeps the $name preset's own numbers", ({ size, variables }) => {
    expect(variablesOf(theme, size)).toMatchObject(
      Object.fromEntries(Object.entries(variables).filter(([, value]) => typeof value === "number")),
    )
  })
})
