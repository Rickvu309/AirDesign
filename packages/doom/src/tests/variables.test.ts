import { describe, expect, it } from "vitest"
import { testTheme } from "../testing/theme.js"
import {
  bindable,
  boundValue,
  categoryOf,
  misbinding,
  resolveVariables,
  themeVariables,
  variableCategories,
} from "../model/index.js"

describe("variables", () => {
  it("resolves a name through the names it points at", () => {
    const { variables, problems } = resolveVariables([{ "space.300": 24, "gap.group": "{space.300}" }])
    expect(problems).toEqual([])
    expect(variables["gap.group"]).toBe(24)
  })

  it("lets a later layer change a value without adding a name", () => {
    const { variables } = resolveVariables([
      { "space.300": 24, "space.200": 16, "gap.group": "{space.300}" },
      { "gap.group": "{space.200}" },
    ])
    expect(variables["gap.group"]).toBe(16)
  })

  it("keeps every old theme name pointing at its new name", () => {
    const { variables, problems } = resolveVariables([themeVariables(testTheme)])
    expect(problems).toEqual([])
    expect(variables.accent1).toBe(testTheme.colors.accent1)
    expect(variables.accent1).toBe(variables["color.palette.accent1"])
    expect(variables.body).toEqual(variables["text.body"])
    expect(variables.soft).toEqual(testTheme.effectStyles.soft)
    expect(
      resolveVariables([themeVariables(testTheme), { "color.emphasis": "{accent1}" }]).variables["color.emphasis"],
    ).toBe(testTheme.colors.accent1)
  })

  it("builds each text style from the theme's font, size, weight, leading and tracking in em", () => {
    const { variables } = resolveVariables([themeVariables(testTheme)])
    const body = testTheme.textStyles.body
    expect(variables["text.body"]).toEqual({
      fontFamily: testTheme.fonts[body.font],
      fontSize: body.size,
      fontWeight: body.weight,
      lineHeight: body.lineHeight,
      letterSpacing: Math.round((body.tracking / body.size) * 10_000) / 10_000,
    })
  })

  it("refuses a name that points back at itself and still resolves the rest", () => {
    const { variables, problems } = resolveVariables([
      { "space.100": "{space.200}", "space.200": "{space.100}", "space.300": 24 },
    ])
    expect(problems).toEqual([
      "space.100: refers to itself: space.100 -> space.200 -> space.100",
      "space.200: refers to itself: space.200 -> space.100 -> space.200",
    ])
    expect(variables["space.300"]).toBe(24)
  })

  it("refuses a value of the wrong kind, a missing name and a name in no category", () => {
    const { problems } = resolveVariables([
      {
        "radius.card": "large",
        "opacity.100": 1.5,
        "gap.group": "{space.300}",
        "motion.fast": 200,
        "color.rule": "text+85",
      },
    ])
    expect(problems).toEqual([
      "radius.card: radius.card is not a number",
      "opacity.100: opacity.100 is not a fraction",
      "gap.group: refers to space.300, which is not defined",
      "motion.fast: motion.fast belongs to no category",
    ])
  })

  it("gives every group to exactly one category", () => {
    const groups = variableCategories.flatMap((category) => category.groups)
    expect(new Set(groups).size).toBe(groups.length)
    expect(categoryOf("layout.margin.side")?.name).toBe("layout")
  })

  it("lets a name set only the fields its category is scoped to", () => {
    expect(misbinding("radius.card", ["radius"])).toBeUndefined()
    expect(misbinding("gap.group", ["layout", "gap"])).toBeUndefined()
    expect(misbinding("space.600", ["layout", "rankGap"])).toBeUndefined()
    expect(misbinding("inset.card", ["text", "padding", "b"])).toBeUndefined()
    expect(misbinding("stroke.thin", ["stroke", "sides", "t"])).toBeUndefined()
    expect(misbinding("sizing.dot", ["box", "h"])).toBeUndefined()
    expect(misbinding("sizing.marker", ["sizing", "minH"])).toBeUndefined()
    expect(misbinding("layout.region.body.w", ["sizing", "maxW"])).toBeUndefined()
    expect(misbinding("space.100", ["sizing", "maxW"])).toEqual({
      scopes: ["gap", "padding", "position"],
      scope: "width",
    })
    expect(misbinding("accent1", ["fills", "color"])).toBeUndefined()
    expect(misbinding("color.rule", ["effects", "0", "color"])).toBeUndefined()
    expect(misbinding("radius.card", ["layout", "gap"])).toEqual({ scopes: ["radius"], scope: "gap" })
    expect(misbinding("opacity.200", ["stroke", "weight"])).toEqual({ scopes: ["opacity"], scope: "strokeWidth" })
    expect(misbinding("space.100", ["name"])).toEqual({ scopes: ["gap", "padding", "position"], scope: undefined })
    expect(misbinding("motion.fast", ["layout", "gap"])).toEqual({ scopes: [], scope: "gap" })
  })

  it("takes any part's own setting, a number or a theme colour, without knowing the part", () => {
    const { variables, problems } = resolveVariables([
      {
        "stroke.heavy": 4,
        "color.rule": "text+85",
        "part.ribbon.thickness": "{stroke.heavy}",
        "part.ribbon.ink": "{color.rule}",
        "part.ribbon.edge": "background2+12",
        "part.ribbon.label": "bold",
      },
    ])
    expect(problems).toEqual(["part.ribbon.label: part.ribbon.label is not a number or color"])
    expect([variables["part.ribbon.thickness"], variables["part.ribbon.ink"]]).toEqual([4, "text+85"])
    for (const field of [["stroke", "weight"], ["box", "h"], ["layout", "padding", "t"], ["radius"], ["opacity"]])
      expect(misbinding("part.ribbon.thickness", field), field.join(".")).toBeUndefined()
    for (const field of [
      ["fills", "0", "color"],
      ["strokes", "0", "color"],
      ["text", "spans", "0", "color"],
    ])
      expect(misbinding("part.ribbon.edge", field), field.join(".")).toBeUndefined()
  })

  it("binds a colour field only to a part's setting, and gives the field the variable's colour", () => {
    expect(bindable("part.ribbon.edge", "strokes.0.color")).toBe(true)
    expect(bindable("color.rule", "strokes.0.color")).toBe(false)
    expect(bindable("accent1", "fills.0.color")).toBe(false)
    const variables = { "part.ribbon.edge": "background2+12", "part.ribbon.thickness": 4 }
    expect(boundValue(variables, "part.ribbon.edge", "strokes.0.color")).toEqual({ var: "background2", tint: 0.12 })
    expect(boundValue(variables, "part.ribbon.thickness", "stroke.weight")).toBe(4)
  })

  it("lets a plot's band share and thickest mark take chart variables, and nothing else", () => {
    for (const axis of ["x", "y"]) {
      expect(misbinding("chart.barShare", ["layout", axis, "share"])).toBeUndefined()
      expect(misbinding("chart.barMax", ["layout", axis, "max"])).toBeUndefined()
      expect(misbinding("space.100", ["layout", axis, "max"])).toEqual({
        scopes: ["gap", "padding", "position"],
        scope: "chart",
      })
    }
    expect(misbinding("chart.barShare", ["opacity"])).toEqual({ scopes: ["chart"], scope: "opacity" })
  })

  it("gives every category at least one scope", () => {
    expect(variableCategories.filter((category) => category.scopes.length === 0)).toEqual([])
  })
})

describe("retired names", () => {
  it("forwards a retired name to the name that replaced it, given as data", () => {
    const { variables, problems } = resolveVariables(
      [{ "chart.barRatio": 0.6, "chart.labelGap": "{chart.barShare}" }],
      { "chart.barShare": "chart.barRatio" },
    )
    expect(problems).toEqual([])
    expect(variables["chart.barShare"]).toBe(0.6)
    expect(variables["chart.labelGap"]).toBe(0.6)
  })
})
