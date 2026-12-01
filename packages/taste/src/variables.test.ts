import { oldVariableNames, resolveVariables, variableCategories } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import core from "../files/variables/core.json" with { type: "json" }
import renamed from "../files/variables/renamed.json" with { type: "json" }
import { formats, styles, variableLayersOf, variablesOf } from "./index.js"

const each = (prefix: string, names: readonly (string | number)[]) => names.map((name) => `${prefix}.${String(name)}`)
const textStyles = ["display", "bigNumber", "title", "heading", "body", "body2", "caption", "label"]
const partSettings = Object.keys(core).filter((name) => name.startsWith("part."))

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
    ...each("color.status", ["positive", "negative", "total", "caution", "neutral"]),
    ...each("color.series", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, "muted"]),
    ...each("color.ramp.sequential", [1, 2, 3, 4, 5]),
    ...each("color.ramp.diverging", [1, 2, 3, 4, 5]),
    "color.ramp.empty",
  ],
  fontFamily: each("font", ["heading", "body", "mono"]),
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
      100,
      150,
      200,
      250,
      300,
      350,
      400,
      500,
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
    ...each("inset", ["text", "card"]),
  ],
  sizing: each("sizing", [
    "dot",
    "bubble.smallest",
    "bubble.largest",
    "scale.w",
    "scale.labelled.w",
    "heat.h",
    "heat.large.h",
    "waffle.large",
    "waffle.medium",
    "waffle",
    "waffle.small",
    "marker.small",
    "marker",
    "rank",
    "icon.small",
    "icon.medium",
    "icon.large",
    "avatar.small",
    "avatar.medium",
    "avatar.large",
    "logo",
    "logoLarge",
    "logoWide",
    "rule",
    "progress",
    "percent",
    "pie",
    "gauge",
    "gauge.h",
    "gauge.small",
    "gauge.small.h",
    "operator",
    "step",
    "step.small",
    "decision",
    "status",
    "row",
    "row.dense",
    "node",
    "set",
    "venn.w",
    "venn.h",
    "ring.1",
    "ring.2",
    "ring.3",
    "ring.4",
    "lane",
    "post",
    "hub",
    "hub.item",
    "dotRow",
    "dotRow.compact",
    "accent.w",
    "accent.h",
  ]),
  layout: [
    ...each("layout.slide", ["w", "h"]),
    "layout.margin.side",
    ...each("layout.region", [
      "title.y",
      "body.y",
      "body.w",
      "body.h",
      "bar.w",
      "slope.w",
      "plot.w",
      "bubble.w",
      "barNames.w",
      "roadmapNames.w",
      "laneNames.w",
      "stack.w",
      "steps.w",
      "kpi.w",
      "figurePicture.h",
      "callout.w",
      "checklist.w",
      "cycle.w",
      "tracker.w",
      "scorecard.w",
      "rating.w",
      "owners.w",
      "statement.w",
      "reading.w",
      "matrix.w",
      "pie.w",
      "gauge.w",
      "picture.w",
      "picture.h",
      "screen.w",
      "screen.h",
      "phone.w",
      "phone.h",
      "tiles.h",
      "tiles.w",
      "video.w",
      "video.h",
      "cardPicture.h",
      "cardPictureSmall.h",
      "hero.w",
      "equation.h",
      "pictureText.h",
      "source.y",
      "sparklineTable.w",
    ]),
    ...each("layout.grid", ["columns", "gutter"]),
  ],
  radius: each("radius", ["none", "small", "medium", "large", "xlarge", "full", "card"]),
  strokeWidth: each("stroke", ["hairline", "thin", "regular", "heavy", "icon"]),
  strokeStyle: each("line", ["solid", "dashed", "dotted"]),
  shadow: each("shadow", ["soft", "lifted", "glow"]),
  opacity: each("opacity", [100, 200, 300, 400]),
  chart: each("chart", [
    "barShare",
    "barMax",
    "columnMax",
    "stackShare",
    "stackMax",
    "rankBar",
    "binShare",
    "divergingShare",
  ]),
  blur: each("blur", ["soft", "strong"]),
  part: partSettings,
}

const looks = styles.flatMap((style) =>
  [
    { label: style.id, theme: style.theme },
    ...style.variants.map((variant) => ({ label: `${style.id} ${variant.name}`, theme: variant.theme })),
  ].flatMap((look) =>
    formats.map((format) => ({
      label: `${look.label} ${format.name}`,
      theme: look.theme,
      size: { w: format.variables["layout.slide.w"] as number, h: format.variables["layout.slide.h"] as number },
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
    const wide = { w: 1920, h: 1080 }
    expect(variablesOf(clinical.theme, wide)["color.rule"]).toBe("text+85")
    expect(variablesOf(contrast.theme, wide)["color.rule"]).toBe("text+60")
    expect(Object.keys(variablesOf(contrast.theme, wide)).sort()).toEqual(
      Object.keys(variablesOf(clinical.theme, wide)).sort(),
    )
  })

  it("gives each style its own card corner", () => {
    const card = (id: string) =>
      variablesOf(styles.find((style) => style.id === id)!.theme, { w: 1920, h: 1080 })["radius.card"]
    expect(["consulting", "editorial", "midnight", "neutral", "technical"].map(card)).toEqual([4, 0, 20, 16, 8])
  })
})
