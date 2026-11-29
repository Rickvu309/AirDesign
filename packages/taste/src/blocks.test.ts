import { describe, expect, it, vi } from "vitest"

import { checkLayout } from "./block-tree.js"
import { block, blocks, formats, style, styles } from "./index.js"
import { kitFor, parts } from "./parts/index.js"

import midnight from "../files/styles/midnight.json" with { type: "json" }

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
      props: { stroke: { sides: { t: "{stroke.thin}" } }, layout: column },
      children: [{ name: "Measure" }],
    })
    expect(() => checkLayout(held)).not.toThrow()
  })

  it("refuses content in a part that holds none, and drawing in the content it holds", () => {
    expect(() => kit.part("caption", {}, { children: [label] })).toThrow("sample: caption holds no content")
    expect(() => kit.part("rule", {}, { fills: [], children: [] } as never)).toThrow("rule: draw fills with a part")
    expect(() => kit.part("caption", {}, { layout: column })).toThrow("sample: caption holds no content")
  })
})

describe("part settings a style tunes", () => {
  const tuned = async (parts: unknown) => {
    vi.resetModules()
    vi.doMock("../files/styles/midnight.json", () => ({ default: { ...midnight, parts } }))
    try {
      return await import("./index.js")
    } finally {
      vi.doUnmock("../files/styles/midnight.json")
      vi.resetModules()
    }
  }

  it("draws a part with the setting its deck's style tunes, and every other style keeps the part's own", async () => {
    const taste = await tuned({ rule: { weights: { default: "{stroke.heavy}" } } })
    const kpiIn = (id: string) => taste.block("kpi", {}, { theme: taste.style(id)!.theme, size: wide }).props
    expect(kpiIn("midnight")).toMatchObject({ stroke: { weight: 4, sides: { t: 4 } } })
    expect(kpiIn("neutral")).toMatchObject({ stroke: { weight: 2, sides: { t: 2 } } })
  })

  it.each([
    {
      fault: "an unknown part",
      parts: { ribbon: { weights: { default: "{stroke.heavy}" } } },
      note: /midnight\.json: no part ribbon/,
    },
    {
      fault: "an unknown setting",
      parts: { rule: { dash: "{line.dashed}" } },
      note: /midnight\.json: rule has no setting dash/,
    },
    {
      fault: "a typed number where the part names a variable",
      parts: { rule: { weights: { default: 4 } } },
      note: /midnight\.json: rule weights must be shaped like \{"default":"\{stroke\.thin\}"/,
    },
  ])("refuses $fault and names the style, part and setting", async ({ parts, note }) => {
    await expect(tuned(parts)).rejects.toThrow(note)
  })
})
