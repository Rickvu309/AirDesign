import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"
import { describe, expect, it } from "vitest"
import { layerLabel } from "./layer-label"
import { testTheme } from "@airdesign/doom/testing"

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        { type: "shape", name: "Revenue", props: { text: doom.textFromMarkdown("$4.2M", "body") } },
        {
          type: "shape",
          props: { text: doom.textFromMarkdown(`Churn fell ${"by a lot ".repeat(8)}\nsecond line`, "body") },
        },
        { type: "shape", props: { fills: [{ kind: "solid", color: { var: "accent1" } }] } },
        { type: "shape", props: { geometry: { kind: "path", d: "M0 0 L100 0 L50 80 Z" } } },
      ],
    },
  ],
})
const [named, worded, plain, drawn] = grown.doom.children.get(grown.slides[0]!) ?? []

describe("a layer's label in Aira's undo line", () => {
  it("quotes its name, else the start of its first line of words, else names its kind", () => {
    expect(layerLabel(grown.doom, named!)).toBe("“Revenue”")
    expect(layerLabel(grown.doom, worded!)).toBe("“Churn fell by a lot by a lot by a lot by…”")
    expect(layerLabel(grown.doom, plain!)).toBe("a shape")
  })

  it("calls an added page a page in a page file, and an added slide a slide in a deck", () => {
    const labelled = (product: doom.Product) => {
      const { edit } = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] })
      const root = edit.writes.find(({ prop, value }) => prop === "type" && value === "deck")!.node
      const writes = [...edit.writes, { node: root, prop: "product" as const, value: product }]
      const file = doom.applyEdit(doom.emptyDoom, { ...edit, writes, rev: doom.rev(1) })
      if (doom.isRefusal(file)) throw new Error(JSON.stringify(file))
      const by = { mint: () => doom.nodeId("t:1"), placement: placementRules, starts: startRules }
      const added = doom.intentWrites(file, [{ op: "insert", kind: "slide" }], by)
      if (!("after" in added)) throw new Error(JSON.stringify(added))
      return layerLabel(added.after, doom.nodeId("t:1"))
    }
    expect({ deck: labelled("deck"), page: labelled("page") }).toEqual({ deck: "“Slide 2”", page: "“Page 2”" })
  })

  it("names its kind with the design panel's word", () => {
    expect(layerLabel(grown.doom, drawn!)).toBe("a vector")
  })
})
