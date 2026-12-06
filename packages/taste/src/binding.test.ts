import * as doom from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"

import { block, formats, startRules, styles, variablesOf } from "./index.js"

import midnight from "../files/procedures/choose-style/styles/midnight.json" with { type: "json" }
import { switchVariables } from "./testing/switch-style.js"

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
    slides: [{ children: [card, block("kpi", {}, { theme, size: wide }), block("table", {}, { theme, size: wide })] }],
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
      "strokes.0.opacity": "part.rule.faded",
      "stroke.weight": "part.rule.weight.default",
      "stroke.sides.t": "part.rule.weight.default",
      "sizing.minW": "sizing.kpi.minimum.w",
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
      const narrow = switchVariables(fold, { op: "variables", size: standard }).after
      expect(stale(narrow)).toEqual([])
      expect(lookOf(narrow, card)).toEqual(wanted(theme, standard))
      expect(doom.propOf(narrow.nodes.get(kpi), "box")?.w).toBe(variablesOf(theme, standard)["layout.region.kpi.w"])
      const back = switchVariables(narrow, { op: "variables", size: wide }).after
      expect(lookOf(back, card)).toEqual(wanted(theme, wide))
    }
  })
})

describe("a part setting one style tunes", () => {
  const tunedByMidnight = async (variables: Readonly<Record<string, string>>) => {
    vi.resetModules()
    vi.doMock("../files/procedures/choose-style/styles/midnight.json", () => ({
      default: { ...midnight, variables: { ...midnight.variables, ...variables } },
    }))
    try {
      return { taste: await import("./index.js"), core: await import("@airdesign/doom") }
    } finally {
      vi.doUnmock("../files/procedures/choose-style/styles/midnight.json")
      vi.resetModules()
    }
  }

  it("restyles a table's row rules in the colour the style gives the row part, after a switch between every pair of styles", async () => {
    const { taste, core } = await tunedByMidnight({ "part.row.color": "accent1-40" })
    const ruleOf = (fold: doom.Doom) => {
      const row = [...fold.nodes.values()].find((node) => node.name === "Enterprise")
      return core.propOf(row, "strokes")
    }
    const wanted = (id: string) =>
      core.namedColor(String(taste.variablesOf(taste.style(id)!.theme, wide)["part.row.color"]))
    expect(["midnight", "technical", "neutral"].map(wanted)).toEqual([
      { var: "accent1", tint: -0.4 },
      { var: "text", tint: 0.8 },
      { var: "text", tint: 0.85 },
    ])
    for (const from of taste.styles) {
      const fold = core.doomFromTree({
        theme: from.theme,
        size: wide,
        slides: [{ children: [taste.block("table", {}, { theme: from.theme, size: wide })] }],
      }).doom
      expect(ruleOf(fold), from.id).toEqual([{ kind: "solid", color: wanted(from.id) }])
      for (const to of taste.styles.filter((each) => each !== from)) {
        const deck = [...fold.nodes.values()].find((node) => node.type === "deck")!.id
        const landing = core.land(fold, [{ node: deck, prop: "theme", value: to.theme }], {
          author: { kind: "person", id: "quan" },
          once: `rule-${from.id}-${to.id}`,
          measure,
          starts: taste.startRules,
          variables: taste.variablesOf,
        } as doom.LandBy)
        if (core.isRefusal(landing)) throw new Error(JSON.stringify(landing))
        const { theme, size } = core.deckOf(landing.after)
        expect(core.staleBindings(landing.after, taste.variablesOf(theme, size)), `${from.id} to ${to.id}`).toEqual([])
        expect(ruleOf(landing.after), `${from.id} to ${to.id}`).toEqual([{ kind: "solid", color: wanted(to.id) }])
      }
    }
  })

  it("follows a switch between every pair of styles and leaves no old value", async () => {
    const { taste, core } = await tunedByMidnight({ "part.rule.weight.default": "{stroke.heavy}" })
    const ruleOf = (fold: doom.Doom) => {
      const kpi = [...fold.nodes.values()].find((node) => node.name === "KPI")
      return core.propOf(kpi, "stroke")
    }
    const wanted = (id: string) => {
      const variables = taste.variablesOf(taste.style(id)!.theme, wide)
      return id === "midnight" ? variables["stroke.heavy"] : variables["stroke.thin"]
    }
    expect([wanted("midnight"), wanted("neutral")]).toEqual([4, 2])
    for (const from of taste.styles) {
      const fold = core.doomFromTree({
        theme: from.theme,
        size: wide,
        slides: [{ children: [taste.block("kpi", {}, { theme: from.theme, size: wide })] }],
      }).doom
      expect(ruleOf(fold), from.id).toMatchObject({ weight: wanted(from.id), sides: { t: wanted(from.id) } })
      for (const to of taste.styles.filter((each) => each !== from)) {
        const by = {
          author: { kind: "person", id: "quan" },
          once: `${from.id}-${to.id}`,
          measure,
          starts: taste.startRules,
        }
        const deck = [...fold.nodes.values()].find((node) => node.type === "deck")!.id
        const landing = core.land(fold, [{ node: deck, prop: "theme", value: to.theme }], {
          ...by,
          variables: taste.variablesOf,
        } as doom.LandBy)
        if (core.isRefusal(landing)) throw new Error(JSON.stringify(landing))
        const { theme, size } = core.deckOf(landing.after)
        expect(core.staleBindings(landing.after, taste.variablesOf(theme, size)), `${from.id} to ${to.id}`).toEqual([])
        expect(ruleOf(landing.after), `${from.id} to ${to.id}`).toMatchObject({
          weight: wanted(to.id),
          sides: { t: wanted(to.id) },
        })
      }
    }
  })
})
