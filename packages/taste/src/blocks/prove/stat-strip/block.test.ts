import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { problemsWithoutIcons } from "../../../testing/icons.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const { minimum, forms } = blocks().find(({ name }) => name === "stat-strip")!
const strip = forms[0]!.minimum.w

const withIcons = {
  figures: [
    { figure: "$96M", label: "Online sales in FY26", source: "Finance close pack, Q4 2026", icon: "shopping-cart" },
    { figure: "1.9M", label: "Loyalty members in the Nordics", source: "CRM extract, December 2026", icon: "users" },
    {
      figure: "4.6",
      label: "Average delivery rating out of 5",
      source: "Customer survey, November 2026 (n=1,240)",
      icon: "star",
    },
  ],
}

const five = {
  figures: [
    ...withIcons.figures.map((each) => ({ ...each, icon: "" })),
    { figure: "92%", label: "Deliveries on time in Q4", source: "Logistics scorecard, Q4 2026", icon: "" },
    { figure: "14", label: "Stores opened in Benelux", source: "Property pipeline, FY26", icon: "" },
  ],
}

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number, h?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("stat-strip", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = {
    ...tree,
    props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w, ...(h === undefined ? {} : { h }) } },
  }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const nameOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "name") ?? ""
  const texts = (node: doom.Resolved): { name: string; box: doom.Box; size: number; chars: string; lines: number }[] =>
    node.children.flatMap((child) => [
      ...(child.text === undefined || child.text === null
        ? []
        : [
            {
              name: nameOf(child),
              box: { ...child.box, x: node.box.x + child.box.x, y: node.box.y + child.box.y },
              size: child.text.lines.flatMap((line) => line.runs).find((run) => run.text.trim() !== "")?.size ?? 0,
              chars: doom.propOf(fold.nodes.get(child.id as doom.NodeId), "text")?.chars ?? "",
              lines: child.text.lines.length,
            },
          ]),
      ...texts(child),
    ])
  const spilling = (node: doom.Resolved, at: { x: number; y: number }): string[] =>
    node.children.flatMap((child) => {
      const box = { ...child.box, x: at.x + child.box.x, y: at.y + child.box.y }
      const ink = Math.max(0, ...(child.text?.lines ?? []).map((line) => box.x + line.x + line.ink))
      const past = [
        ...(box.x + box.w > at.x + node.box.w + 1 ? ["right"] : []),
        ...(ink > root!.box.x + root!.box.w + 1 ? ["ink"] : []),
        ...(box.y + box.h > root!.box.y + root!.box.h + 1 ? ["bottom"] : []),
      ]
      return [...past.map((side) => `${nameOf(child)} past ${side}`), ...spilling(child, box)]
    })
  return {
    tree,
    root: root!,
    spilling: spilling(root!, { x: root!.box.x, y: root!.box.y }),
    facts: root!.children,
    nameOf,
    texts: texts(root!),
    text: (name: string) => texts(root!).find((each) => each.name === name)!,
    problems: doom.layoutProblems(fold, grown.slides, estimate, problemRules),
    icons: [...fold.nodes.values()].filter((node) => doom.propOf(node, "geometry")?.kind === "icon"),
  }
}

const iconOf = (node: doom.Node) => {
  const geometry = doom.propOf(node, "geometry")
  return geometry?.kind === "icon" ? geometry.name : ""
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`stat-strip drew ${JSON.stringify(props)}`)
}

describe("the stat strip", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        const own = drawn({}, id, format)
        const boxes = [
          own,
          drawn({}, id, format, minimum.w),
          drawn(
            {},
            id,
            format,
            Math.min(
              Math.round(own.root.box.w * 1.5),
              Number(variablesOf(style(id)!.theme, format.size)["layout.region.body.w"]),
            ),
            Math.round(own.root.box.h * 1.5),
          ),
          drawn(withIcons, id, format),
          drawn(five, id, format),
          drawn(five, id, format, minimum.w + 200),
          drawn({}, id, format, strip),
        ]
        expect(boxes.map(({ problems }) => problems)).toEqual(boxes.map(() => []))
        expect(boxes.map(({ spilling }) => spilling)).toEqual(boxes.map(() => []))
      })

  it("gives every figure a column of one width, one figure size and one label size", () => {
    const { facts, nameOf, texts, root } = drawn({})
    expect(facts.map(nameOf)).toEqual([
      "Figure: Online sales in FY26",
      "Figure: Loyalty members in the Nordics",
      "Figure: Average delivery rating out of 5",
    ])
    expect(new Set(facts.map(({ box }) => Math.round(box.w))).size).toBe(1)
    expect(facts.every(({ box }) => box.y === facts[0]!.box.y)).toBe(true)
    const numbers = texts.filter(({ name }) => name.startsWith("Number"))
    const labels = texts.filter(({ name }) => name.startsWith("Label"))
    expect(numbers.map(({ chars }) => chars)).toEqual(["$96M", "1.9M", "4.6"])
    expect(new Set(numbers.map(({ size }) => size)).size).toBe(1)
    expect(new Set(labels.map(({ size }) => size)).size).toBe(1)
    expect(numbers[0]!.size).toBeGreaterThan(labels[0]!.size)
    expect(root.box.w).toBe(Number(variablesOf(style("consulting")!.theme, formats[0]!.size)["layout.region.body.w"]))
  })

  it("puts each label under its own figure, nearer to it than to any other figure, and all labels on one top line", () => {
    const { texts } = drawn({})
    const numbers = texts.filter(({ name }) => name.startsWith("Number"))
    const labels = texts.filter(({ name }) => name.startsWith("Label"))
    expect(new Set(labels.map(({ box }) => Math.round(box.y))).size).toBe(1)
    for (const [at, label] of labels.entries()) {
      const own = numbers[at]!
      expect(label.box.y).toBeGreaterThan(own.box.y)
      const near = (figure: (typeof numbers)[number]) =>
        Math.hypot(label.box.x - figure.box.x, label.box.y - figure.box.y)
      expect(Math.min(...numbers.map(near))).toBe(near(own))
    }
  })

  it("wraps a long label on word boundaries without shrinking its figure or dropping its label off the top line", () => {
    const long = {
      figures: [
        { figure: "38%", label: "Group sales made online across every Nordic market", source: "", icon: "" },
        { figure: "1.9M", label: "Members", source: "", icon: "" },
        { figure: "4.6", label: "Rating", source: "", icon: "" },
      ],
    }
    const { texts, problems } = drawn(long)
    expect(problems).toEqual([])
    const labels = texts.filter(({ name }) => name.startsWith("Label"))
    expect(labels[0]!.lines).toBeGreaterThan(1)
    expect(new Set(labels.map(({ box }) => Math.round(box.y))).size).toBe(1)
    const numbers = texts.filter(({ name }) => name.startsWith("Number"))
    expect(new Set(numbers.map(({ size }) => size)).size).toBe(1)
  })

  it("gives each figure its own source note under its label, and none where the figures share one source", () => {
    const { texts } = drawn({})
    const sources = texts.filter(({ name }) => name.startsWith("Source"))
    expect(sources.map(({ chars }) => chars)).toEqual([
      "Source: Finance close pack, Q4 2026",
      "Source: CRM extract, December 2026",
      "Source: Delivery survey, Nov 2026 (n=1,240)",
    ])
    const labels = texts.filter(({ name }) => name.startsWith("Label"))
    for (const [at, source] of sources.entries()) expect(source.box.y).toBeGreaterThan(labels[at]!.box.y)
    expect(sources[0]!.size).toBeLessThan(labels[0]!.size)
    const shared = drawn({ figures: [...withIcons.figures].map((each) => ({ ...each, source: "" })) })
    expect(shared.texts.filter(({ name }) => name.startsWith("Source"))).toEqual([])
  })

  it("draws no icons by default, one icon a figure at one size when every figure names one, and none when one is missing", () => {
    expect(drawn({}).icons).toEqual([])
    const all = drawn(withIcons)
    expect(all.icons).toHaveLength(3)
    expect(all.icons.map((node) => iconOf(node))).toEqual(["lucide/shopping-cart", "lucide/users", "lucide/star"])
    const badges = all.facts.flatMap(({ children }) => children.filter((child) => all.nameOf(child).startsWith("Icon")))
    expect(new Set(badges.map(({ box }) => `${String(box.w)}x${String(box.h)}`)).size).toBe(1)
    const short = { figures: withIcons.figures.map((each, at) => (at === 1 ? { ...each, icon: "" } : each)) }
    expect(drawn(short).icons).toEqual([])
    expect(problemsWithoutIcons("stat-strip", withIcons)).toEqual([])
  })

  it("notes fewer than three or more than five figures toward kpi, comparison or a table, draws them, and refuses only what cannot fit", () => {
    const figures = (count: number) =>
      Array.from({ length: count }, (_, at) => ({
        ...five.figures[at % five.figures.length]!,
        label: `${five.figures[at % five.figures.length]!.label} ${String(at)}`,
      }))
    const [two] = notesOf(() => drawn({ figures: figures(2) }))
    expect(two).toMatchObject({ field: "figures", code: "block-count" })
    expect(two!.note).toContain("kpi")
    expect(two!.note).toContain("comparison")
    const [six] = notesOf(() => drawn({ figures: figures(6) }))
    expect(six).toMatchObject({ field: "figures", code: "block-count" })
    expect(six!.note).toContain("table")
    expect(notesOf(() => drawn(five))).toEqual([])
    for (const count of [1, 2, 6, 8, 9]) {
      const strip = drawn({ figures: figures(count) })
      expect(strip.facts.length, String(count)).toBe(count)
      expect(strip.problems, String(count)).toEqual([])
      expect(strip.spilling, String(count)).toEqual([])
    }
    expect(refusal({ figures: figures(12) })).toMatchObject({ field: "box", message: expect.stringMatching(/breaks/) })
  })

  it("draws the figures smaller in a box too narrow for the strip, keeping every layer's name", () => {
    const wide = drawn(five)
    const narrow = drawn(five, "consulting", formats[0]!, minimum.w + 200)
    expect(narrow.texts.map(({ name }) => name)).toEqual(wide.texts.map(({ name }) => name))
    const small = narrow.text("Number: Online sales in FY26")
    expect(small.size).toBeLessThan(wide.text("Number: Online sales in FY26").size)
    expect(small.size).toBeGreaterThanOrEqual(36)
    expect(small.size / narrow.text("Label: Online sales in FY26").size).toBeGreaterThanOrEqual(1.28)
    expect(new Set(narrow.texts.filter(({ name }) => name.startsWith("Number")).map(({ size }) => size)).size).toBe(1)
    expect(narrow.facts.map(({ box }) => Math.round(box.y))).toEqual(
      narrow.facts.map(() => Math.round(narrow.facts[0]!.box.y)),
    )
    expect((narrow.tree.props as { sizing: { minW: number } }).sizing.minW).toBe(minimum.w)
    for (const { id } of styles)
      expect(drawn({}, id, formats[0]!, strip).text("Number: Online sales in FY26").size, id).toBe(
        drawn({}, id, formats[0]!).text("Number: Online sales in FY26").size,
      )
  })
})

describe("the stat strip's focus", () => {
  it("draws the figure the title names in the accent and quiets the others, and refuses a focus that is no label", async () => {
    const { drawn } = await import("../../../testing/drawn-chart.js")
    const chart = drawn("stat-strip", { focus: "Loyalty members in the Nordics" })
    expect(chart.text("Number: Loyalty members in the Nordics").spans[0]!.color).toEqual({ var: "accent1" })
    expect(chart.text("Number: Online sales in FY26").spans[0]!.color).toEqual({ var: "text2" })
    const equal = drawn("stat-strip", {})
    expect(equal.text("Number: Online sales in FY26").spans[0]!.color).toEqual(
      equal.text("Number: Loyalty members in the Nordics").spans[0]!.color,
    )
    expect(() => drawn("stat-strip", { focus: "Margin" })).toThrow(
      /stat-strip: focus must be "" or one of "Online sales in FY26"/,
    )
  })
})
