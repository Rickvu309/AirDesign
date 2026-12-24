import { oldVariableNames, resolveVariables } from "@airdesign/doom"
import { variableCategories } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import renamed from "../files/variables/renamed.json" with { type: "json" }
import { formats, styles, variablesOf } from "./index.js"
import { variableLayersOf } from "./variables/index.js"
import { baseVariables } from "./variables/index.js"

const each = (prefix: string, names: readonly (string | number)[]) => names.map((name) => `${prefix}.${String(name)}`)
const textStyles = ["display", "bigNumber", "title", "heading", "body", "body2", "caption", "label"]
const defaults = new Set([Object.keys(baseVariables), ...formats.map(({ variables }) => Object.keys(variables))].flat())
const namesIn = (prefix: string) => [...defaults].filter((name) => name.startsWith(`${prefix}.`))

const namesByCategory: Readonly<Record<string, readonly string[]>> = {
  color: [
    ...each("color.palette", [
      "text",
      "background",
      "text2",
      "background2",
      ...each("accent", [1, 2, 3, 4, 5, 6]).map((name) => name.replace(".", "")),
      "link",
      "followedLink",
      "caution",
      "positive",
      "negative",
      "total",
    ]),
    ...each("color.text", ["default", "muted", "onEmphasis"]),
    ...each("color.surface", ["default", "raised"]),
    "color.emphasis",
    "color.rule",
    "color.logo.card",
    ...each("color.serviceBlueprint", ["blue", "teal", "sky", "mint", "blueText", "tealText"]),
    ...["fire", "rain", "gate", "shadow", "dusk", "day"].flatMap((script) =>
      each(`color.script.${script}`, ["base", "accent", "shadow", "rim", "skyTop", "skyBottom"]),
    ),
    ...each("color.script", ["black", "white"]),
    ...each("color.peep.skin", ["light", "warm", "tan", "brown", "deep"]),
    ...each("color.peep.hair", ["black", "brown", "blonde", "auburn", "gray"]),
    ...each("color.peep.clothes", ["coral", "teal", "navy", "gold"]),
    "color.peep.ink",
    "color.peep.paper",
    ...each("color.status", ["positive", "negative", "total", "caution", "neutral"]),
    ...each("color.series", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, "muted"]),
    ...each("color.ramp.sequential", [1, 2, 3, 4, 5]),
    ...each("color.ramp.diverging", [1, 2, 3, 4, 5, "lower"]),
    "color.ramp.empty",
    ...each("color.zonePoster", ["badge", "badgeText"]),
    ...each("color.window.notice", ["top", "bottom", "edge", "glow", "words", "header", "accent", "mark", "markInk"]),
    ...each("color.window.title", ["top", "bottom", "edge", "glow", "words", "header", "accent", "mark", "markInk"]),
    "color.zoneService.badge",
  ],
  fontFamily: each("font", ["heading", "body", "mono", "serviceBlueprint"]),
  fontSize: each("size", [16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 88, 96, 108, 120, 132, 144]),
  fontWeight: each("weight", ["regular", "medium", "semibold", "bold"]),
  lineHeight: each("leading", textStyles),
  letterSpacing: each("tracking", textStyles),
  textStyle: each("text", textStyles),
  spacing: [
    ...each("space", [
      "0",
      "025",
      "050",
      "075",
      100,
      125,
      150,
      200,
      250,
      300,
      350,
      400,
      500,
      575,
      600,
      700,
      800,
      900,
      1200,
      1400,
      1600,
      2000,
    ]),
    ...each("gap", ["related", "group", "section"]),
    ...each("inset", ["text", "card", "timeline.step"]),
  ],
  sizing: namesIn("sizing"),
  layout: [
    ...each("layout.slide", ["w", "h"]),
    "layout.margin.side",
    ...namesIn("layout.region"),
    ...namesIn("layout.zonePoster"),
    ...namesIn("layout.posterPair"),
    ...each("layout.grid", ["columns", "gutter"]),
    ...each("layout.placement", [
      "smallestFreeWidthShare",
      "smallestFreeHeightShare",
      "edgeShare",
      "freeMarginShare",
      "strokeReachShare",
      "iconStrokeDivisor",
    ]),
    ...each("layout.map", ["outlineBleed", "outlineDecimals", "maxSimplification", "detailExtentKilometres"]),
    "layout.code.tabColumns",
    "layout.fill.most",
    ...each("layout.quality", [
      "minContrast",
      "largeTextMinContrast",
      "meaningHueGap",
      "thinRule",
      "imageScale",
      "titleZone",
      "sourceZone",
      "lineWidth",
      "markWidth",
      "underReach",
      "emptyBand",
      "squeezedChart",
      "titleGapSlack",
      "sourceSlack",
    ]),
  ],
  radius: each("radius", ["none", "small", "medium", "large", "xlarge", "full", "card"]),
  strokeWidth: [...each("stroke", ["hairline", "thin", "regular", "heavy", "icon"]), "stroke.zoneService.route"],
  strokeStyle: each("line", ["solid", "dashed", "dotted"]),
  shadow: each("shadow", ["soft", "lifted", "glow"]),
  opacity: [
    ...each("opacity", [100, 200, 300, 400, 650, 900]),
    ...each("opacity.figure.shade", [0, 1, 2, 3]),
    ...each("opacity.zoneService", ["plain", "offline", "failed", "boundary", "rule", "marked"]),
  ],
  chart: each("chart", [
    "barShare",
    "barMax",
    "columnMax",
    "stackShare",
    "stackMax",
    "rankBar",
    "binShare",
    "divergingShare",
    ...each("axis.tickStep", ["one", "two", "twoAndHalf", "five", "ten"]),
    "axis.tickIntervals",
  ]),
  blur: each("blur", ["soft", "strong"]),
  part: namesIn("part"),
}

const looks = styles.flatMap((style) =>
  [
    { label: style.id, theme: style.theme },
    ...style.variants.map((variant) => ({ label: `${style.id} ${variant.name}`, theme: variant.theme })),
  ].flatMap((look) =>
    formats.map((format) => ({
      label: `${look.label} ${format.name}`,
      theme: look.theme,
      size: format.size,
    })),
  ),
)

describe("variables", () => {
  it("lists each name once in every variable category", () => {
    expect(Object.keys(namesByCategory).sort()).toEqual(variableCategories.map(({ name }) => name).sort())
    const names = Object.values(namesByCategory).flat()
    expect(names).toHaveLength(new Set(names).size)
  })

  it.each(looks)("defines every name of every category in $label", ({ theme, size }) => {
    const { variables, problems } = resolveVariables(variableLayersOf(theme, size))
    expect(problems).toEqual([])
    const old = new Set([...Object.keys(oldVariableNames), ...Object.keys(renamed)])
    expect(
      Object.keys(variables)
        .filter((name) => !old.has(name))
        .sort(),
    ).toEqual(Object.values(namesByCategory).flat().sort())
  })

  it.each(looks)("builds every text style in $label from a size and a weight on the scale", ({ theme, size }) => {
    const variables = variablesOf(theme, size)
    const steps = (group: string) =>
      Object.entries(variables).flatMap(([name, value]) => (name.startsWith(`${group}.`) ? [value] : []))
    for (const name of namesByCategory.textStyle!) {
      const built = variables[name] as { readonly fontSize: number; readonly fontWeight: number }
      expect(steps("size"), `${name} size`).toContain(built.fontSize)
      expect(steps("weight"), `${name} weight`).toContain(built.fontWeight)
    }
  })

  it.each(looks)("resolves every old name to its new name's value in $label", ({ theme, size }) => {
    const variables = variablesOf(theme, size)
    for (const [old, now] of Object.entries(oldVariableNames)) {
      expect(variables[old], old).toBeDefined()
      expect(variables[old], old).toEqual(variables[now])
    }
    expect(variables.accent1).toBe(theme.colors.accent1)
    expect(variables.body).toMatchObject({ fontSize: theme.textStyles.body.size })
  })

  it("lets a mode change a variable without adding a name", () => {
    const clinical = styles.find((style) => style.id === "clinical")!
    const contrast = clinical.variants.find((variant) => variant.name === "contrast")!
    const wide = { w: 1920, h: 1080, product: "deck" as const }
    expect(variablesOf(clinical.theme, wide)["color.rule"]).toBe("text+85")
    expect(variablesOf(contrast.theme, wide)["color.rule"]).toBe("text+60")
    expect(Object.keys(variablesOf(contrast.theme, wide)).sort()).toEqual(
      Object.keys(variablesOf(clinical.theme, wide)).sort(),
    )
  })

  it("gives each style its own card corner", () => {
    const card = (id: string) =>
      variablesOf(styles.find((style) => style.id === id)!.theme, { w: 1920, h: 1080, product: "deck" })["radius.card"]
    expect(["consulting", "editorial", "midnight", "neutral", "technical"].map(card)).toEqual([4, 0, 20, 16, 8])
  })
})
