import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, startRules, styles, variablesOf } from "./index.js"

const wide = formats.find((format) => format.name === "wide")!.size
const standard = formats.find((format) => format.name === "standard")!.size
const measure = doom.measureWith({})
let edits = 0

function landed(fold: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  edits += 1
  const by = { author: { kind: "person", id: "quan" }, once: `edit-${String(edits)}`, measure, starts: startRules }
  const landing = doom.land(fold, writes, { ...by, variables: variablesOf } as doom.LandBy)
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

const stale = (fold: doom.Doom) => {
  const { theme, size } = doom.deckOf(fold)
  return doom.staleBindings(fold, variablesOf(theme, size))
}

function boundDeck(theme: doom.Theme): {
  readonly fold: doom.Doom
  readonly card: doom.NodeId
  readonly kpi: doom.NodeId
} {
  const variables = variablesOf(theme, wide)
  const card: doom.TreeNode = {
    type: "frame",
    name: "Card",
    props: {
      box: { x: 120, y: 280, w: 1680, h: 400, rotation: 0, flipH: false, flipV: false },
      radius: variables["radius.card"] as number,
      layout: {
        mode: "row",
        gap: variables["gap.group"] as number,
        padding: { t: 0, r: 0, b: 0, l: 0 },
        align: "top-left",
      },
      stroke: { weight: variables["stroke.thin"] as number, align: "inside", dash: "solid" },
      fills: [{ kind: "solid", color: { var: "accent1" }, opacity: variables["opacity.200"] as number }],
      bound: {
        "box.x": "layout.margin.side",
        "box.w": "layout.region.body.w",
        radius: "radius.card",
        "layout.gap": "gap.group",
        "stroke.weight": "stroke.thin",
        "fills.0.opacity": "opacity.200",
      },
    },
  }
  const grown = doom.doomFromTree({
    theme,
    size: wide,
    slides: [{ children: [card, block("kpi", {}, { theme, size: wide })] }],
  })
  const [placedCard, placedKpi] = doom.childrenOf(grown.doom, grown.slides[0]!)
  return { fold: grown.doom, card: placedCard!.id, kpi: placedKpi!.id }
}

const deckNode = (fold: doom.Doom) => [...fold.nodes.values()].find((node) => node.type === "deck")!.id

const lookOf = (fold: doom.Doom, id: doom.NodeId) => {
  const node = fold.nodes.get(id)
  const layout = doom.propOf(node, "layout")
  return {
    x: doom.propOf(node, "box")?.x,
    w: doom.propOf(node, "box")?.w,
    radius: doom.propOf(node, "radius"),
    gap: layout?.mode === "row" ? layout.gap : undefined,
    weight: doom.propOf(node, "stroke")?.weight,
    opacity: doom.propOf(node, "fills")?.[0]?.opacity,
  }
}

const wanted = (theme: doom.Theme, size: { readonly w: number; readonly h: number }) => {
  const variables = variablesOf(theme, size)
  return {
    x: variables["layout.margin.side"],
    w: variables["layout.region.body.w"],
    radius: variables["radius.card"],
    gap: variables["gap.group"],
    weight: variables["stroke.thin"],
    opacity: variables["opacity.200"],
  }
}

describe("bound layers follow a switch between any two styles and formats", () => {
  it("records the variables a block names as its layers' bindings", () => {
    const { fold, kpi } = boundDeck(styles[0]!.theme)
    expect(doom.propOf(fold.nodes.get(kpi), "bound")).toEqual({
      "box.w": "layout.region.kpi.w",
      "layout.gap": "space.100",
      "layout.padding.t": "inset.card",
      "strokes.0.opacity": "opacity.200",
      "stroke.weight": "stroke.thin",
      "stroke.sides.t": "stroke.thin",
    })
  })

  for (const from of styles)
    it(`leaves no old value when a ${from.id} deck switches to any other style`, () => {
      const { fold, card } = boundDeck(from.theme)
      for (const to of styles.filter((each) => each !== from)) {
        const switched = landed(fold, [{ node: deckNode(fold), prop: "theme", value: to.theme }])
        expect(stale(switched), `${from.id} to ${to.id}`).toEqual([])
        expect(lookOf(switched, card), `${from.id} to ${to.id}`).toEqual(wanted(to.theme, wide))
      }
    })

  it("keeps a style's own values when only its colours or fonts change", () => {
    const consulting = styles.find((each) => each.id === "consulting")!.theme
    const brand = styles.find((each) => each.id === "midnight")!.theme.colors.accent1
    const { fold, card } = boundDeck(consulting)
    const branded = {
      ...consulting,
      colors: { ...consulting.colors, accent1: brand },
      fonts: { heading: "Lora", body: "Lora" },
    }
    const after = landed(fold, [{ node: deckNode(fold), prop: "theme", value: branded }])
    expect(lookOf(after, card)).toEqual(lookOf(fold, card))
    expect(stale(after)).toEqual([])
  })

  it("leaves no old value when a deck switches from wide to 4:3 and back", () => {
    for (const { theme } of styles) {
      const { fold, card, kpi } = boundDeck(theme)
      const narrow = landed(fold, [{ node: deckNode(fold), prop: "size", value: standard }])
      expect(stale(narrow)).toEqual([])
      expect(lookOf(narrow, card)).toEqual(wanted(theme, standard))
      expect(doom.propOf(narrow.nodes.get(kpi), "box")?.w).toBe(variablesOf(theme, standard)["layout.region.kpi.w"])
      const back = landed(narrow, [{ node: deckNode(fold), prop: "size", value: wide }])
      expect(lookOf(back, card)).toEqual(wanted(theme, wide))
    }
  })
})
