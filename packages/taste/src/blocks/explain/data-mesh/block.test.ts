import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { laidBlock } from "../../../testing/laid-block.js"

import { block } from "../../../catalog/index.js"
import { retailConsumers, retailElements, retailLinks, retailPoster, retailProducts, retailZones } from "./sample.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const measure = doom.measureWith({})
const wide = formats.find(({ name }) => name === "wide")!
const deck = { theme: styles.find(({ id }) => id === "consulting")!.theme, size: wide.size }

function laid(props: unknown, on: Parameters<typeof block>[2] = deck) {
  const tree = block("data-mesh", props, on)
  const grown = doom.doomFromTree({ ...on, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  const flat: doom.Resolved[] = []
  const walk = (layer: doom.Resolved) => {
    flat.push(layer)
    for (const child of layer.children ?? []) walk(child)
  }
  layers.forEach(walk)
  const nameOf = (layer: doom.Resolved) => doom.propOf(grown.doom.nodes.get(doom.readNodeId(layer.id)!), "name") ?? ""
  return {
    root: doom.childrenOf(grown.doom, slide)[0]!,
    problems: [
      ...doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
      ...lineProblems(grown.doom, layers),
    ],
    names: flat.map(nameOf),
    boxes: new Map(flat.map((layer) => [nameOf(layer), layer.box] as const)),
    texts: flat.flatMap(({ text }) => (text === null ? [] : [text.lines.flatMap(({ runs }) => runs)])),
    height: layers[0]!.box.h,
  }
}

const sample = {
  elements: retailElements,
  zones: retailZones,
  links: retailLinks,
  products: retailProducts,
  consumers: retailConsumers,
}

describe("data-mesh", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the retail sample in ${id} at ${format.name} without a problem`, () => {
        const { problems, names } = laid({}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names).toContain("Orders registers")
        expect(names).toContain("Orders port to Marketing analytics")
      })

  for (const { id, theme } of styles)
    it(`draws the four-domain poster in ${id} with every text at 24 px or more`, () => {
      const { problems, texts, root } = laid(retailPoster, { theme, size: wide.size })
      expect(doom.propOf(root, "origin")?.form).toBe("poster")
      expect(problems).toEqual([])
      expect(Math.min(...texts.flat().map(({ size }) => size))).toBeGreaterThanOrEqual(24)
    })

  it("draws the read and each registration as lines and keeps no key", () => {
    const { names } = laidBlock("data-mesh", sample)
    expect(names).toContain("Orders port to Marketing analytics")
    expect(names).toContain("Orders registers")
    expect(names).not.toContain("Key")
  })

  it.each([
    [{ hub: "Catalogue", spokes: ["Orders", "Customers"] }, "use hub-and-spoke"],
    [{ stages: ["Raw", "Clean", "Curated"] }, "use data-pipeline"],
    [{ elements: retailElements, zones: retailZones, links: retailLinks }, "use hub-and-spoke"],
    [{ ...sample, products: retailProducts.slice(1) }, 'give "Orders" its owner and port'],
    [{ ...sample, links: retailLinks.slice(1) }, 'register "Orders" in the catalogue'],
    [
      {
        ...sample,
        links: retailLinks.slice(0, 2),
        elements: retailElements.slice(0, -1),
        zones: retailZones.slice(0, -1),
        consumers: [],
      },
      "give at least one consumer",
    ],
    [{ ...sample, consumers: [] }, 'give "Marketing analytics" its owner team'],
    [
      { ...sample, links: [...retailLinks.slice(0, 2), { from: "Orders", to: "Marketing analytics", over: "SQL" }] },
      "set over to its port",
    ],
    [
      { ...sample, links: [...retailLinks, { from: "Orders database", to: "Orders", over: "batch" }] },
      "use data-pipeline",
    ],
  ])("refuses %j", (props, note) => {
    expect(() => block("data-mesh", props, deck)).toThrow(note)
  })

  it("refuses the slide size for a four-domain mesh and splits a mesh beyond the poster", () => {
    expect(() => block("data-mesh", { ...retailPoster, size: "slide" }, deck)).toThrow("use auto or poster")
    const fifth = {
      ...retailPoster,
      elements: [
        ...retailPoster.elements,
        { name: "Returns log", layer: "Returns domain", type: "source", technology: "Amazon S3", does: "" },
        { name: "Returns", layer: "Returns domain", type: "product", technology: "", does: "" },
      ],
      zones: [...retailPoster.zones, { name: "Returns domain", icon: "" }],
      products: [...retailPoster.products, { name: "Returns", owner: "Service team", port: "Returns API" }],
      links: [...retailPoster.links, { from: "Returns", to: "Catalogue", over: "registers" }],
    }
    expect(() => block("data-mesh", fifth, deck)).toThrow("split it into two diagrams")
  })
})

it("notes more platform parts and consumers than read well, and refuses only what cannot fit", () => {
  const grown = (type: string, count: number) => {
    const like = sample.elements.find((part) => part.type === type)!
    const names = Array.from({ length: count }, (_, at) => `Extra ${String(at + 1)}`)
    const read = retailLinks.find(({ to }) => to === like.name)
    return {
      ...sample,
      size: "slide",
      elements: [...sample.elements, ...names.map((name) => ({ ...like, name }))],
      ...(read === undefined
        ? {}
        : {
            consumers: [...sample.consumers, ...names.map((name) => ({ name, owner: "Sales team" }))],
            links: [...retailLinks, ...names.map((name) => ({ ...read, to: name }))],
          }),
    }
  }
  expect(notedDraw("data-mesh", {}).notes).toEqual([])
  const platform = notedDraw("data-mesh", grown("platform", 2))
  expect(platform).toMatchObject({ refused: undefined, problems: [] })
  expect(platform.notes).toEqual([
    { field: "elements", code: "block-count", note: expect.stringContaining("platform parts are more than the 3") },
  ])
  const read = notedDraw("data-mesh", grown("consumer", 4))
  expect(read.notes[0]!.note).toContain("more than the 2 a slide")
  expect(read.refused).toMatch(/^box: .*px of height/)
})
