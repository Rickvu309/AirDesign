import { type ProductSize, type Props, doomFromTree, layoutProblems, measureWith, slidesOf } from "@airdesign/doom"
import { readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { checkLayout, partNamesOf, type TemplateNode } from "./tree/index.js"
import { isPart } from "./tree/testing.js"
import { definitions } from "./catalog/block-list.js"
import { blockDefinitions, drawnAt } from "./catalog/index.js"
import { block, blockOf, blocks, formats, rebuildOf, style, styles, type Style, variablesOf } from "./index.js"
import { partVariablesByName, blockVariablesByNeed } from "./variables/testing.js"
import { type Kit, kitFor, parts } from "./parts/index.js"
import { problemRules } from "./problem-rules.js"
import { sampleOf } from "./testing/samples.js"
import { sweptStyles } from "./testing/swept-styles.js"
import { baseVariables, type Format } from "./variables/index.js"

const wide = formats[0]!.size
const standard = formats[1]!.size
const blockCases = blocks()

const placedIn = new Map<string, ReturnType<typeof block>>()

function placed(name: string, { id, theme }: Style, format: Format) {
  const key = `${name} ${id} ${format.name}`
  const tree = placedIn.get(key) ?? block(name, {}, { theme, size: format.size })
  placedIn.set(key, tree)
  return tree
}

describe.each([...new Set(blockCases.map(({ need }) => need))])("%s blocks", (need) => {
  const listed = blockCases.filter((block) => block.need === need)
  const look = sweptStyles[0]!
  const { id, theme } = look

  it.each(definitions.filter((definition) => definition.need === need))(
    "builds $name and its declared variants using only parts and layout frames, with unique sibling names",
    ({ name, props, variants }) => {
      const draw = (input: Readonly<Record<string, unknown>>) => block(name, input, { theme, size: wide })
      expect(placed(name, look, formats[0]!)).toMatchObject({ type: "frame", props: { origin: { block: name } } })
      for (const variant of variants) {
        const selectors = Object.entries(props).filter(([, { options }]) => options?.includes(variant))
        expect(selectors, `${name} in ${id} / wide: one property must select "${variant}"`).toHaveLength(1)
        const [field] = selectors[0]!
        const input = { ...sampleOf(name, variant), [field]: variant }
        expect(draw(input)).toMatchObject({ type: "frame", props: { origin: { block: name, props: input } } })
      }
    },
  )

  it.each(listed)(
    "holds $name's root at the minimum of the layout it draws, no larger than its own box",
    ({ name }) => {
      for (const drawn of formats) {
        const { name: format, size } = drawn
        const { box, bound, sizing, origin } = placed(name, look, drawn).props as Props
        const variables = variablesOf(theme, size)
        const { forms } = blockOf(name, variables, theme)!
        const { minimum } = forms.find(({ form }) => form === (origin.form ?? forms[0]!.form))!
        const widthBinding = bound?.["sizing.minW"]
        const width = widthBinding === undefined ? minimum.w : Number(variables[widthBinding])
        expect(width, `${name} ${format} width floor`).toBeGreaterThanOrEqual(minimum.w)
        expect(sizing, `${name} ${format}`).toMatchObject({
          minW: width,
          ...(minimum.h === undefined ? {} : { minH: minimum.h }),
        })
        expect(box.w >= width && box.h >= (minimum.h ?? 0), `${name} ${format}`).toBe(true)
      }
    },
  )

  it.each(listed)("draws $name using parts and layout frames in a box too narrow for any form", ({ name }) => {
    expect(() => block(name, {}, { theme, size: wide, room: { w: 1 } })).not.toThrow()
  })
})

describe("blocks and parts", () => {
  const estimate = measureWith({})
  for (const format of formats)
    for (const look of sweptStyles)
      for (const { name, forms } of blocks(variablesOf(look.theme, format.size), look.theme))
        it(`draws every ${name} layout with no problems at its minimum in ${look.id} / ${format.name}`, () => {
          const { theme } = look
          const { size } = format
          const { origin } = placed(name, look, format).props as Props
          const fitsWidth = blockDefinitions.get(name)?.fitWidth === true
          for (const { form, minimum } of forms) {
            const base = fitsWidth
              ? rebuildOf({ ...origin, form }, {}, { theme, size, room: minimum }).base
              : drawnAt({ ...origin, form }, { theme, size }, {}).tree
            const props = base.props as Props
            const shrunk = { ...base, props: { ...props, box: { ...props.box, x: 0, y: 0, ...minimum } } }
            const { doom } = doomFromTree({ theme, size, slides: [{ children: [shrunk] }] })
            const problems = layoutProblems(
              doom,
              slidesOf(doom).map((slide) => slide.id),
              estimate,
              problemRules,
            )
            expect(problems, `${name} ${form}`).toEqual([])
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

describe("the form a block draws for its box", () => {
  const { theme } = style("neutral")!
  const originOf = (tree: ReturnType<typeof block>) => (tree.props as { origin: Props["origin"] }).origin
  const formIn = (name: string, size: ProductSize, room?: { w: number }) =>
    originOf(block(name, {}, { theme, size, ...(room === undefined ? {} : { room }) })).form

  it("keeps the driver equation in a row, puts the result below at half the wide body, and stacks the terms at half the 4:3 body", () => {
    expect([formIn("driver-equation", wide), formIn("driver-equation", standard)]).toEqual([undefined, undefined])
    expect(formIn("driver-equation", wide, { w: 840 })).toBe("result below")
    expect(formIn("driver-equation", standard, { w: 624 })).toBe("stacked")
  })

  it("sets the two-by-two's words smaller in a box half its width", () => {
    expect(formIn("two-by-two", wide)).toBeUndefined()
    expect(formIn("two-by-two", wide, { w: 380 })).toBe("compact")
  })

  it("refuses an unknown block by naming the closest spellings and the kit skill, not every block", () => {
    const refusal = (name: unknown) => {
      try {
        block(name, {}, { theme, size: wide })
      } catch (error) {
        return error as { field: string; message: string }
      }
      throw new Error(`${String(name)} drew a block`)
    }
    const misspelt = refusal("timelin")
    expect(misspelt.field).toBe("block")
    expect(misspelt.message).toContain("timeline")
    expect(misspelt.message).toContain('airdesign_read_skill({ name: "kit" })')
    expect(misspelt.message).not.toContain("waterfall")
    expect(refusal("colum").message).toMatch(/column(?!-)/)
    expect(refusal(undefined).message).toContain('airdesign_read_skill({ name: "kit" })')
    for (const name of ["timelin", "stacked-colum", "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz", undefined])
      expect(refusal(name).message.length).toBeLessThan(160)
  })

  it("rebuilds from the form the block drew, and fits the new drawing to the block's box", () => {
    const placed = block("two-by-two", {}, { theme, size: wide, room: { w: 380 } })
    const origin = originOf(placed)
    const { base, next } = rebuildOf(origin, { focus: "Exit" }, { theme, size: wide, room: { w: 760 } })
    expect(base).toEqual(placed)
    expect(originOf(next)).toEqual({ block: "two-by-two", props: { ...origin.props, focus: "Exit" } })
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
    ).toThrow('"KPI": draw strokes with a part')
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

  it("draws a titled box with its title and empty content", () => {
    const box = kit.part("titled-box", { title: "Financial impact" })
    expect(box.children?.[0]).toMatchObject({
      type: "shape",
      name: "Box title",
      props: { text: { chars: "Financial impact" } },
    })
    expect(box.children?.[1]?.children).toEqual([])
  })

  it.each([
    { part: "picture-mask", frame: { treatment: "backdrop" }, shape: { treatment: "mask" } },
    { part: "highlight", frame: { look: "code-line" }, shape: { look: "ring" } },
  ])("keeps editable children in the frame treatment of $part", ({ part, frame, shape }) => {
    const place = { layout: column, children: [label] }
    expect(kit.part(part, frame, place)).toMatchObject({ type: "frame", props: { layout: column }, children: [label] })
    expect(() => kit.part(part, shape, place)).toThrow(`sample: ${part} holds no content in this treatment`)
  })

  it("places a simple part in its parent's layout beside the anchor the part sets for itself", () => {
    const value = kit.part("value-label", { text: "412" }, { plot: { x: 412, y: 0 } })
    expect(value.props).toMatchObject({ plot: { x: 412, y: 0, align: "center-left" } })
    const moved = kit.part("value-label", {}, { plot: { x: 0, align: "top-left" } })
    expect(moved.props).toMatchObject({ plot: { x: 0, align: "top-left" } })
  })

  it("refuses content in a part that holds none, and drawing in the content it holds", () => {
    expect(() => kit.part("caption", {}, { children: [label] })).toThrow("sample: caption holds no content")
    expect(() => kit.part("rule", {}, { fills: [], children: [] } as never)).toThrow('"rule": draw fills with a part')
    expect(() => kit.part("caption", {}, { layout: column })).toThrow("sample: caption holds no content")
  })
})

describe("words in a part", () => {
  const kit = kitFor({ name: "sample" })
  const { theme } = styles[0]!
  const measure = measureWith({})
  const lastLines = (node: TemplateNode, widths: readonly number[]) =>
    widths.map((width) => {
      const text = (node.props as Props).text
      const { lines } = measure(text, theme, width)
      return text.chars.slice(lines.at(-1)!.start).trim()
    })
  const widths = Array.from({ length: 120 }, (_, at) => 120 + at * 4)
  const words = "Fewer customers ordered: active accounts down 9%"

  it("never leaves a note's last word alone on its line", () => {
    const alone = (line: string) => !/\s/.test(line)
    expect(lastLines(kit.part("label", { text: words }), widths).some(alone)).toBe(true)
    expect(lastLines(kit.part("note", { text: words }), widths).filter(alone)).toEqual([])
  })
})

describe("part settings", () => {
  const namedIn = (value: unknown, field: string): readonly string[] => {
    if (field === "text.chars" || (value === "{font.mono}" && /^text\.spans\.\d+\.font$/.test(field))) return []
    if (typeof value === "string") return /^\{([^{}]+)\}$/.exec(value)?.slice(1) ?? []
    if (typeof value !== "object" || value === null) return []
    return Object.entries(value).flatMap(([key, each]) => namedIn(each, field === "" ? key : `${field}.${key}`))
  }
  const ownedBy = (key: string, part: string) => key.startsWith(`part.${part}.`)
  const namedBy = (node: TemplateNode, owner: string, insidePart = false): readonly string[] => {
    const sharesLayer = partNamesOf(node).filter((part) => part !== owner)
    return [
      ...namedIn(node.props ?? {}, "").filter((key) =>
        insidePart ? ownedBy(key, owner) : sharesLayer.every((part) => !ownedBy(key, part)),
      ),
      ...(node.children ?? []).flatMap((child) => namedBy(child, owner, insidePart || isPart(node) || isPart(child))),
    ]
  }
  const choices = (props: (typeof parts)[number]["props"]) =>
    Object.entries(props).flatMap(([key, { options = [] }]) => options.map((option) => ({ [key]: option })))
  const presentations: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>> = {
    bar: [
      { treatment: "candle", candle: "flat" },
      { treatment: "range", end: "open" },
      { treatment: "range", emphasis: "emphasised" },
      { treatment: "range", emphasis: "muted" },
    ],
    "code-mark": [{ treatment: "line", line: "let count = 1" }],
    rule: [{ treatment: "table-divider", emphasis: "muted" }],
    "marker-number": [{ treatment: "step", number: 12 }],
    region: [{ edge: "map", fill: "missing" }],
    "leader-line": [{ backing: "photo", end: "arrow" }],
    "flow-arrow": [{ from: "Start", to: "End", ends: "clear" }],
    boundary: [
      { outline: "zone", icon: "globe" },
      { outline: "tab", icon: "circle-check" },
    ],
    arrow: [
      { treatment: "route", emphasis: "emphasised" },
      { treatment: "route", emphasis: "muted" },
    ],
    connector: [
      { treatment: "route", emphasis: "emphasised" },
      { treatment: "route", emphasis: "muted" },
    ],
    node: [
      { treatment: "service", icon: "server", emphasis: "emphasised" },
      { treatment: "service", icon: "server", emphasis: "muted" },
      { treatment: "service", icon: "aws/lambda", emphasis: "emphasised", does: "Runs code" },
      { treatment: "service", icon: "server", tile: "compact" },
      { treatment: "service", icon: "server", tile: "hub" },
      { treatment: "service", icon: "server", tile: "row", does: "Runs code" },
      { treatment: "panel", emphasis: "emphasised" },
      { treatment: "tile", detail: "symbol", icon: "server", emphasis: "emphasised" },
      { treatment: "tile", detail: "symbol", icon: "server" },
    ],
    "titled-box": [{ treatment: "panel", emphasis: "emphasised" }],
    legend: [
      { treatment: "allocations", marker: "numbered", allocations: [{ label: "Pilot", amount: "USD 500" }] },
      { sampleSize: "proportional", flow: "column", entries: [{ part: "bubble", words: "100", diameter: 70 }] },
    ],
    "status-mark": [
      { treatment: "step-number", stepState: "done" },
      { treatment: "step-dot", stepState: "current" },
      { treatment: "rating-glyph", state: "positive" },
      { treatment: "rating-glyph", state: "caution", size: "small", emphasis: "muted" },
    ],
  }
  const named = parts.map((part) => {
    const { name, props } = part
    const sample = "text" in props ? { text: "Sample words" } : {}
    const cases =
      name === "flow-arrow"
        ? [{}, ...choices(props), ...choices(props).map((choice) => ({ from: "Start", to: "End", ...choice }))]
        : [{}, ...choices(props)]
    const kit = kitFor(part)
    const numbers = new Set<string>()
    const observed: Kit = {
      ...kit,
      number(reference) {
        numbers.add(reference.slice(1, -1))
        return kit.number(reference)
      },
    }
    const aliases = [...cases, ...(presentations[name] ?? [])].flatMap((choice) =>
      namedBy(part.build({ ...sample, ...choice }, observed), name),
    )
    return {
      part: name,
      settings: Object.keys(partVariablesByName[name] ?? {}),
      names: [...new Set([...numbers, ...aliases])],
    }
  })

  it("draws each part, in every choice it offers, with only its own settings", () => {
    expect(named.flatMap(({ part, names }) => names.filter((name) => !name.startsWith(`part.${part}.`)))).toEqual([])
  })

  it("registers every part variable file under the name of its part", () => {
    const folder = new URL("../files/variables/by-part/", import.meta.url)
    expect(readdirSync(folder).toSorted()).toEqual(
      Object.keys(partVariablesByName)
        .map((name) => `${name}.json`)
        .toSorted(),
    )
  })

  it("defines every part setting used to place or draw a part in every style and format, and no other", () => {
    const reached = new Set(named.flatMap(({ names }) => names))
    for (const definition of definitions) {
      const kit = kitFor(definition)
      const observed: Kit = {
        ...kit,
        number(reference) {
          if (reference.startsWith("{part.")) reached.add(reference.slice(1, -1))
          return kit.number(reference)
        },
      }
      for (const variant of [undefined, ...definition.variants])
        definition.build(sampleOf(definition.name, variant), observed)
    }
    for (const key of reached)
      for (const alias of namedIn(baseVariables[key], "")) if (alias.startsWith("part.")) reached.add(alias)
    const drawn = [...reached]
    for (const { part, settings } of named) {
      expect(settings.toSorted(), part).toEqual(drawn.filter((key) => ownedBy(key, part)).toSorted())
    }
    const folded = new Set(Object.values(blockVariablesByNeed).flatMap(({ base }) => Object.keys(base)))
    expect(Object.values(partVariablesByName).flatMap(Object.keys).sort()).toEqual(
      drawn.filter((name) => !folded.has(name)).toSorted(),
    )
    for (const { id, theme } of styles)
      for (const { name: format, size } of formats) {
        const variables = variablesOf(theme, size)
        expect(
          drawn.filter((name) => variables[name] === undefined),
          `${id} ${format}`,
        ).toEqual([])
      }
  })
})
