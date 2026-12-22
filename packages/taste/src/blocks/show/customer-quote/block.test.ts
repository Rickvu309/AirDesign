import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "customer-quote")!.minimum.w
const photo = "a".repeat(64)
const mark = "b".repeat(64)

function drawn(props: object, look = "neutral", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const tree = block("customer-quote", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const layers = new Map<string, { readonly resolved: doom.Resolved; readonly stored: doom.Node }>()
  const walk = (nodes: readonly doom.Resolved[]) => {
    for (const node of nodes) {
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.set(doom.propOf(stored, "name") ?? "", { resolved: node, stored })
      walk(node.children)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate))
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`customer-quote drew ${JSON.stringify(props)}`)
}

const chars = (layer: { readonly stored: doom.Node } | undefined) => doom.propOf(layer?.stored, "text")?.chars

describe("the customer quote", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("attributes the person, role and company directly below the quote", () => {
    const { layers } = drawn({})
    expect(chars(layers.get("Quote by"))).toBe("Maya Chen\nFinance Director, Northwind")
    expect(layers.get("Quote by")!.resolved.box.y).toBeGreaterThan(layers.get("Quote words")!.resolved.box.y)
    expect(layers.has("Company")).toBe(false)
    expect(layers.has("Photo")).toBe(false)
    expect(layers.has("Voice")).toBe(false)
    expect(layers.has("Title")).toBe(false)
  })

  it("draws an optional claim above the quote", () => {
    const title = "The finance team closes the month in four days"
    const { layers, problems } = drawn({ title })
    expect(problems).toEqual([])
    expect(chars(layers.get("Title"))).toBe(title)
    expect(layers.get("Title")!.resolved.box.y).toBeLessThan(layers.get("Quote")!.resolved.box.y)
  })

  it("puts a given photo in a circle beside the words, and a given logo in the company's place", () => {
    const { layers, problems } = drawn({ picture: photo, logo: mark, logoRatio: 4 })
    expect(problems).toEqual([])
    const face = layers.get("Photo")!
    expect(face.resolved.geometry).toMatchObject({ kind: "ellipse" })
    expect(doom.propOf(face.stored, "fills")?.[0]).toMatchObject({ kind: "image", asset: photo })
    expect(face.resolved.box.x).toBeLessThan(layers.get("Quote")!.resolved.box.x)
    expect(doom.propOf(layers.get("Company mark")!.stored, "fills")?.[0]).toMatchObject({ asset: mark })
    expect(chars(layers.get("Quote by"))).toBe("Maya Chen\nFinance Director, Northwind")
    expect(layers.has("Company name")).toBe(false)
  })

  it("attributes a quote with no name by role and organisation, with no photo or logo", () => {
    const { layers } = drawn({ person: "", role: "Chief medical officer", company: "a regional hospital" })
    expect(chars(layers.get("Quote by"))).toBe("Chief medical officer, a regional hospital")
    expect(layers.has("Company")).toBe(false)
  })

  it("refuses words on two lines and a photo or logo without the person and company, naming the field", () => {
    expect(refusal({ words: "One line.\nAnother line." })).toMatchObject({ field: "words" })
    expect(refusal({ person: "", picture: photo })).toMatchObject({ field: "picture" })
    expect(refusal({ company: "", logo: mark })).toMatchObject({ field: "logo" })
  })

  it("notes several quotes and a quote past 43 words, and draws them", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    let quote: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (quote = drawn({ words: "“We ship faster.” “And we spend less.”" })))).toEqual([
      { field: "words", code: "block-form", note: expect.stringContaining("quote wall") },
    ])
    expect(quote!.problems).toEqual([])
    for (const count of [44, 60, 80]) {
      const words = Array.from({ length: count }, (_, at) => (at % 3 === 0 ? "closing" : "faster")).join(" ")
      expect(notesOf(() => (quote = drawn({ words })))).toEqual([
        { field: "words", code: "block-words", note: expect.stringContaining(`${String(count)} words`) },
      ])
      expect(quote!.problems, String(count)).toEqual([])
    }
  })
})
