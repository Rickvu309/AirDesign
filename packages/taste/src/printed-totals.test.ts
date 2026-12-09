import type { TreeNode } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { fixedFacts } from "./tree/index.js"
import { block, formats, styles } from "./index.js"
import { proveChartSamples } from "./testing/prove-chart-samples.js"
import { sampleOf } from "./testing/samples.js"

type Printed = { readonly value: number; readonly rounding: number }

const multipliers = new Map([
  ["K", 1e3],
  ["M", 1e6],
  ["B", 1e9],
  ["T", 1e12],
])

function figure(text: string): Printed {
  const match = /([−+(\-]?)([\d,]+(?:\.(\d+))?)([KMBT]\b)?/iu.exec(text)
  if (match === null) throw new Error(`Expected a printed number in ${JSON.stringify(text)}`)
  const [, sign, number, decimals, suffix] = match
  const scale = multipliers.get(suffix?.toUpperCase() ?? "") ?? 1
  const value = Number(number!.replaceAll(",", "")) * scale
  return {
    value: sign === "−" || sign === "-" || sign === "(" ? -value : value,
    rounding: scale / 10 ** (decimals?.length ?? 0) / 2,
  }
}

const exact = (value: number): Printed => ({ value, rounding: 0 })
const whole = exact(fixedFacts.percentPerWhole)
const negate = ({ value, rounding }: Printed): Printed => ({ value: -value, rounding })

function expectSum(total: Printed, parts: readonly Printed[]) {
  expect(parts.length).toBeGreaterThan(0)
  const sum = parts.reduce((value, part) => value + part.value, 0)
  const rounding = parts.reduce((value, part) => value + part.rounding, total.rounding)
  const floatingPoint = Number.EPSILON * Math.max(1, Math.abs(total.value), Math.abs(sum)) * parts.length
  expect(
    Math.abs(total.value - sum),
    `Printed ${total.value}, parts sum to ${sum}, allowed rounding ${rounding}`,
  ).toBeLessThanOrEqual(rounding + floatingPoint)
}

const children = (node: TreeNode) => node.children ?? []
const descendants = (node: TreeNode): readonly TreeNode[] =>
  children(node).flatMap((child) => [child, ...descendants(child)])
const props = (node: TreeNode) => (typeof node.props === "function" ? undefined : node.props)
const words = (node: TreeNode) => props(node)?.text?.chars ?? ""
const value = (node: TreeNode) => figure(words(node))
const starts = (nodes: readonly TreeNode[], prefix: string) => nodes.filter(({ name }) => name?.startsWith(prefix))
const ends = (nodes: readonly TreeNode[], suffix: string) => nodes.filter(({ name }) => name?.endsWith(suffix))
const named = (nodes: readonly TreeNode[], name: string) => {
  const node = nodes.find((each) => each.name === name)
  if (node === undefined) throw new Error(`Expected the ${name} layer`)
  return node
}
const child = (node: TreeNode, name: string) => named(children(node), name)
const groups = (tree: TreeNode, key: string) => starts(descendants(tree), key)

function stacked(tree: TreeNode) {
  const layers = descendants(tree)
  const totals = starts(layers, "Total: ")
  for (const total of totals) {
    const group = total.name!.slice("Total: ".length)
    const labels = ends(starts(layers, "Value: "), ` in ${group}`)
    const segments = ends(starts(layers, "Segment: "), ` in ${group}`)
    const percent = words(total).endsWith("%")
    const parts = segments.map((segment) => {
      const key = segment.name!.slice("Segment: ".length)
      const [series] = key.split(` in ${group}`)
      const label = [...labels, ...starts(layers, "Series: ")].find(
        ({ name }) => name === `Value: ${key}` || (total === totals[0] && name === `Series: ${series}`),
      )
      if (label !== undefined) return value(label)
      const span = props(segment)?.plot
      const axis = span?.y instanceof Array ? span.y : span?.x
      if (!Array.isArray(axis) || typeof axis[0] !== "number" || typeof axis[1] !== "number")
        throw new Error(`Expected a drawn segment span for ${key}`)
      return exact((axis[1] - axis[0]) * (percent ? whole.value : 1))
    })
    expectSum(value(total), parts)
  }
  expect(totals.length).toBeGreaterThan(0)
}

function shares(tree: TreeNode) {
  const layers = descendants(tree)
  const groups = new Set(starts(layers, "Segment: ").map(({ name }) => name!.split(" in ").at(-1)!))
  for (const group of groups) {
    const segments = ends(starts(layers, "Segment: "), ` in ${group}`)
    const labels = ends(starts(layers, "Value: "), ` in ${group}`)
    if (labels.length === segments.length) expectSum(whole, labels.map(value))
  }
  expect(groups.size).toBeGreaterThan(0)
}

const cases: Readonly<Record<string, (tree: TreeNode) => void>> = {
  treemap(tree) {
    const tiles = groups(tree, "Tile: ")
    const total = value(child(tree, "Note"))
    expectSum(
      total,
      tiles.map((tile) => value(child(tile, "Value"))),
    )
    expectSum(
      total,
      proveChartSamples.treemap.rows.map(([, amount]) => exact(Number(amount))),
    )
  },
  pie(tree) {
    expectSum(whole, groups(tree, "Name: ").map(value))
    const centre = named(descendants(tree), "Whole")
    expectSum(value(centre), [325, 285, 706, 885].map(exact))
  },
  "pie/pie"(tree) {
    expectSum(whole, groups(tree, "Name: ").map(value))
  },
  waffle(tree) {
    const grids = children(child(tree, "Waffles"))
    expect(grids.length).toBeGreaterThan(0)
    for (const grid of grids) {
      const cells = starts(children(grid), "Cell: ")
      const remainder = cells.filter(
        (cell) => props(cell)?.bound?.["strokes.0.color"] === "part.heat-cell.empty",
      ).length
      const labels = descendants(grid)
      const first = starts(labels, "Share: ")[0]!
      const others = starts(labels, "Others: ").flatMap((label) =>
        Array.from(words(label).matchAll(/\d+%/gu), ([said]) => figure(said)),
      )
      const parts = [value(first), ...others, exact(remainder)]
      expectSum(whole, parts)
      expectSum(exact(cells.length), parts)
    }
  },
  "use-of-funds"(tree) {
    const rows = groups(tree, "Use: ")
    const figures = (row: TreeNode) =>
      words(child(child(row, "Amount column"), "Amount and share"))
        .split(" · ")
        .map(figure)
    const rule = named(descendants(tree), "Total rule")
    const [amount, share] = figures(rule)
    const parts = rows.map(figures)
    expectSum(
      amount!,
      parts.map(([each]) => each!),
    )
    expectSum(
      share!,
      parts.map(([, each]) => each!),
    )
    expectSum(
      value(named(descendants(tree), "Raise")),
      parts.map(([each]) => each!),
    )
  },
  "bar/stacked": stacked,
  "stacked-column": stacked,
  "stacked-column/100%": shares,
  waterfall(tree) {
    const values = groups(tree, "Value: ").map(value)
    expectSum(values.at(-1)!, values.slice(0, -1))
  },
  sankey(tree) {
    const labels = groups(tree, "Node label: ")
    for (const source of ["Passengers", "Crew"]) {
      const parts = starts(labels, `Node label: ${source} who `)
      expectSum(value(named(labels, `Node label: ${source}`)), parts.map(value))
    }
  },
  "composition-bar"(tree) {
    const labels = descendants(tree).filter(
      (node) => /^(?:Value: |Name: )/u.test(node.name ?? "") && /^\d+(?:\.\d+)?%/u.test(words(node)),
    )
    expectSum(whole, labels.map(value))
  },
  "diverging-bar"(tree) {
    const values = groups(tree, "Value: ")
    for (const row of groups(tree, "Name: "))
      expectSum(whole, ends(values, ` in ${row.name!.slice("Name: ".length)}`).map(value))
  },
  mekko(tree) {
    const labels = descendants(tree)
    const direct = starts(labels, "Component: ").filter((node) => words(node).includes("%"))
    const shares = starts(labels, "Share: ")
    const counts = new Map([
      ["First class", [203, 122]],
      ["Second class", [118, 167]],
      ["Third class", [178, 528]],
    ])
    for (const group of starts(labels, "Group: ")) {
      const [name, count] = words(group).split("\n")
      expectSum(figure(count!), counts.get(name!)!.map(exact))
      const values = ends(shares, ` in ${name!}`)
      expectSum(whole, (values.length === 0 ? direct : values).map(value))
    }
  },
  pictogram(tree) {
    for (const panel of groups(tree, "Population: ")) {
      const nodes = descendants(panel)
      const affected = nodes.find(({ name }) => name === "Affected" || name === "Frequency")!
      const [count, total] = words(affected).split(" in ")
      const remaining = value(named(nodes, "Remaining"))
      expectSum(figure(total!), [figure(count!), remaining])
      expectSum(figure(total!), [exact(starts(nodes, "Unit: ").length)])
    }
  },
  pareto(tree) {
    const bars = groups(tree, "Bar: ").map((node) => {
      const span = props(node)?.plot?.y
      if (!Array.isArray(span) || typeof span[1] !== "number") throw new Error("Expected a Pareto bar height")
      return exact(span[1])
    })
    const fullShare = groups(tree, "Share tick ").at(-1)!
    const total = props(fullShare)?.plot?.y
    expect(words(fullShare)).toBe("100%")
    if (typeof total !== "number") throw new Error("Expected 100% to sit at the Pareto total")
    expectSum(exact(total), bars)
  },
  "lesson-plan"(tree) {
    const durations = groups(tree, "Lesson: ").map((row) => value(child(row, "Duration")))
    expectSum(value(named(descendants(tree), "Lesson total")), durations)
  },
  "resource-plan"(tree) {
    const rows = groups(tree, "Category: ")
    for (const total of starts(children(child(tree, "Total")), "Value: ")) {
      const parts = rows.map((row) => words(child(row, total.name!)))
      if (parts.includes("—")) expect(words(total)).toBe("—")
      else expectSum(value(total), parts.map(figure))
    }
  },
  "budget-table"(tree) {
    const rows = groups(tree, "Line: ")
    const total = child(tree, "Total")
    const cost = (cell: TreeNode) => (words(cell) === "—" ? exact(0) : value(cell))
    for (const row of rows)
      expectSum(
        value(child(row, "Total")),
        children(row)
          .filter(({ name }) => name !== "Name" && name !== "Total")
          .map(cost),
      )
    for (const cell of children(total).filter(({ name }) => name !== "Name"))
      expectSum(
        value(cell),
        rows.map((row) => cost(child(row, cell.name!))),
      )
    let lines: TreeNode[] = []
    for (const row of children(tree)) {
      if (row.name?.startsWith("Group: ")) lines = []
      if (row.name?.startsWith("Line: ")) lines.push(row)
      if (row.name?.startsWith("Subtotal: "))
        for (const cell of children(row).filter(({ name }) => name !== "Name"))
          expectSum(
            value(cell),
            lines.map((line) => cost(child(line, cell.name!))),
          )
    }
  },
  "heat-map"(tree) {
    const cells = groups(tree, "Cell: ")
    const totals = groups(tree, "Apart: ")
    expect(totals.length).toBeGreaterThan(0)
    for (const row of totals) {
      const key = row.name!.slice("Apart: ".length)
      expectSum(value(child(row, `Value: ${key}`)), starts(cells, `Cell: ${key} / `).map(value))
    }
  },
  table(tree) {
    const total = child(tree, "Total")
    for (const column of ["FY26 revenue, $M", "Share, %"]) {
      const parts = children(tree).filter(
        (row) => row.name !== "Total" && row.name !== "Header" && children(row).some(({ name }) => name === column),
      )
      expectSum(
        value(child(total, column)),
        parts.map((row) => value(child(row, column))),
      )
    }
  },
  "financial-table"(tree) {
    const statement = child(tree, "Statement")
    const subtotals = [
      ["Gross profit", "Net sales", "Cost of sales"],
      ["Operating profit", "Gross profit", "Selling and administration", "Research and development"],
      ["Net income", "Operating profit", "Income tax"],
    ]
    for (const period of ["FY23", "FY24", "FY25"]) {
      const amount = (name: string) => value(named(descendants(child(statement, name)), `${period}: ${name}`))
      for (const [total, ...parts] of subtotals) expectSum(amount(total!), parts.map(amount))
    }
  },
  "weighted-scoring"(tree) {
    const scores = child(tree, "Scores")
    const header = child(scores, "Header")
    const columns = children(header).filter((node) => children(node).some(({ name }) => name === "Weight"))
    const weights = columns.map((column) => value(child(column, "Weight")))
    expectSum(whole, weights)
    for (const option of starts(children(scores), "Option: ")) {
      const parts = columns.map((column, i) =>
        exact((value(child(child(option, column.name!), "Score")).value * weights[i]!.value) / whole.value),
      )
      expectSum(value(child(child(option, "Total"), "Score")), parts)
    }
  },
  "cost-benefit"(tree) {
    const values = groups(tree, "Value: ").map(value)
    expectSum(values.at(-1)!, [values[0]!, ...values.slice(1, -1).map(negate)])
    const rangeAt = (key: string) =>
      words(child(named(descendants(tree), `Name: ${key}`), "Range"))
        .split(" to ")
        .map(figure)
    const [low, high] = rangeAt("Net")
    const [gainLow, gainHigh] = rangeAt("Benefits")
    const costs = ["Build and rollout", "Running costs"].map(rangeAt)
    expectSum(low!, [gainLow!, ...costs.map(([, high]) => negate(high!))])
    expectSum(high!, [gainHigh!, ...costs.map(([low]) => negate(low!))])
  },
  "participant-flow"(tree) {
    const nodes = descendants(tree).filter((node) => words(node) !== "")
    const counts = (node: TreeNode) =>
      Array.from(words(node).matchAll(/n = ([\d,]+)/gu), ([, said]) => exact(figure(said!).value))
    const count = (name: string) => counts(named(nodes, name))[0]!
    const excluded = count("Screening exclusions title")
    const randomised = count("Randomisation")
    const allocations = starts(nodes, "Allocation: ")
    expectSum(excluded, starts(nodes, "Screening reason: ").flatMap(counts))
    expectSum(
      randomised,
      allocations.map((arm) => counts(arm)[0]!),
    )
    expectSum(count("Eligibility"), [excluded, randomised])
    for (const arm of allocations) {
      const [allocated, received, didNotReceive] = counts(arm)
      expectSum(allocated!, [received!, didNotReceive!])
      const name = arm.name!.slice("Allocation: ".length)
      expectSum(allocated!, counts(named(nodes, `Follow-up: ${name}`)).slice(0, 2))
      expectSum(allocated!, counts(named(nodes, `Analysis: ${name}`)).slice(0, 2))
    }
  },
}

const extraSamples: Readonly<Record<string, readonly object[]>> = {
  "budget-table": [
    {},
    {
      rows: [
        ["USD thousand", "2027", "2028"],
        ["Facilities"],
        ["Rent", "10", "20"],
        ["Energy", "5", "10e"],
        ["Staff"],
        ["Training", "30", "25"],
      ],
    },
  ],
  "heat-map": [
    {
      title: "Peaches shipped the most crates",
      subtitle: "Fruit shipments by region, May 2026, crates",
      source: "",
      columns: ["North", "South", "West", "Total"],
      rows: [
        ["Apples", [3, 5, 4, 12]],
        ["Pears", [2, 8, 3, 13]],
        ["Peaches", [8, 7, 4, 19]],
      ],
      apart: "Total",
      suffix: "",
    },
  ],
  waffle: [
    {},
    {
      categories: ["Full fibre", "Partial fibre"],
      waffles: [
        ["Cities", [68.5, 12.7]],
        ["Rural areas", [28.9, 8.3]],
      ],
    },
  ],
}

describe("printed totals", () => {
  it.each(Object.entries(cases))("%s reconciles its total with its parts within rounding", (key, check) => {
    const [name, variant] = key.split("/")
    for (const sample of extraSamples[key] ?? [{}]) {
      const tree = block(
        name!,
        { ...sampleOf(name!, variant), ...sample },
        { theme: styles[0]!.theme, size: formats[0]!.size },
      )
      check(tree)
    }
  })
})
