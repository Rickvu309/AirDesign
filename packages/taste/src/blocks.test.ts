import { describe, expect, it } from "vitest"

import { checkLayout, type TemplateNode } from "./block-tree.js"
import { block, blocks, formats, style, styles, variablesOf } from "./index.js"
import { kitFor, parts } from "./parts/index.js"

import core from "../files/variables/core.json" with { type: "json" }

const wide = formats[0]!.size
describe("blocks and parts", () => {
  it("builds every block using only parts and layout frames, with unique sibling names", () => {
    for (const { name, props, variants } of blocks())
      for (const variant of variants.length === 0 ? [undefined] : variants) {
        const input = variant !== undefined && "emphasis" in props ? { emphasis: variant } : {}
        const { theme } = styles[0]!
        expect(block(name, input, { theme, size: wide })).toMatchObject({
          type: "frame",
          props: { origin: { block: name } },
        })
      }
  })

  it("builds every compound part using only simple parts", () => {
    for (const part of parts) if (part.tier === "compound") expect(() => part.build({}, kitFor(part))).not.toThrow()
  })

  it("resolves the rule and spacing in scope while leaving the user's braces in text", () => {
    const { theme } = style("neutral")!
    const tree = block("kpi", { value: "{space.100}", emphasis: "emphasised" }, { theme, size: wide })
    expect(tree.props).toMatchObject({
      box: { w: 480 },
      layout: { gap: 8, padding: { t: 28 } },
      strokes: [{ opacity: 0.2 }],
      stroke: { weight: 2, sides: { t: 2 } },
    })
    expect(tree.children?.[0]?.props).toMatchObject({
      text: { chars: "{space.100}", spans: [{ color: { var: "accent1" }, figures: "tabular" }] },
    })
    expect(block("kpi", {}, { theme, size: formats[1]!.size }).props).toMatchObject({ box: { w: 400 } })
  })
})

describe("container parts", () => {
  const kit = kitFor({ name: "sample" })
  const label = kit.part("label", { name: "Measure", text: "Gross margin" })
  const column = { mode: "column", gap: "{space.100}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" } as const

  it("refuses a layout frame that draws, so a block cannot copy a part's strokes onto its own frame", () => {
    const rule = kit.part("rule")
    expect(() =>
      checkLayout({
        type: "frame",
        name: "KPI",
        props: { strokes: rule.props?.strokes ?? [], layout: column } as never,
        children: [label],
      }),
    ).toThrow("KPI: draw strokes with a part")
  })

  it("holds a block's layout and parts inside a container part's own frame", () => {
    const held = kit.part("rule", { name: "KPI" }, { layout: column, children: [label] })
    expect(held).toMatchObject({
      type: "frame",
      name: "KPI",
      props: { stroke: { sides: { t: "{part.rule.weight.default}" } }, layout: column },
      children: [{ name: "Measure" }],
    })
    expect(() => checkLayout(held)).not.toThrow()
  })

  it("places a simple part in its parent's layout beside the anchor the part sets for itself", () => {
    const value = kit.part("value-label", { text: "412" }, { plot: { x: 412, y: 0 } })
    expect(value.props).toMatchObject({ plot: { x: 412, y: 0, align: "center-left" } })
    const moved = kit.part("value-label", {}, { plot: { x: 0, align: "top-left" } })
    expect(moved.props).toMatchObject({ plot: { x: 0, align: "top-left" } })
  })

  it("refuses content in a part that holds none, and drawing in the content it holds", () => {
    expect(() => kit.part("caption", {}, { children: [label] })).toThrow("sample: caption holds no content")
    expect(() => kit.part("rule", {}, { fills: [], children: [] } as never)).toThrow("rule: draw fills with a part")
    expect(() => kit.part("caption", {}, { layout: column })).toThrow("sample: caption holds no content")
  })
})

describe("part settings", () => {
  const namedIn = (value: unknown, field: string): readonly string[] => {
    if (field === "text.chars") return []
    if (typeof value === "string") return /^\{([^{}]+)\}$/.exec(value)?.slice(1) ?? []
    if (typeof value !== "object" || value === null) return []
    return Object.entries(value).flatMap(([key, each]) => namedIn(each, field === "" ? key : `${field}.${key}`))
  }
  const namedBy = (node: TemplateNode): readonly string[] => [
    ...namedIn(node.props ?? {}, ""),
    ...(node.children ?? []).flatMap(namedBy),
  ]
  const kit = kitFor({ name: "sample" })
  const choices = (props: (typeof parts)[number]["props"]) =>
    Object.entries(props).flatMap(([key, { options = [] }]) => options.map((option) => ({ [key]: option })))
  const named = parts.map(({ name, props }) => ({
    part: name,
    names: [...new Set([{}, ...choices(props)].flatMap((choice) => namedBy(kit.part(name, choice))))],
  }))

  it("draws each part, in every choice it offers, with only its own settings, so a style can tune every one of them", () => {
    expect(named.flatMap(({ part, names }) => names.filter((name) => !name.startsWith(`part.${part}.`)))).toEqual([])
  })

  it("defines every part setting a part draws with in every style and format, and no other", () => {
    const drawn = named.flatMap(({ names }) => names).sort()
    expect(
      Object.keys(core)
        .filter((name) => name.startsWith("part."))
        .sort(),
    ).toEqual(drawn)
    for (const { id, theme } of styles)
      for (const { name: format, size } of formats)
        expect(
          drawn.filter((name) => variablesOf(theme, size)[name] === undefined),
          `${id} ${format}`,
        ).toEqual([])
  })
})
