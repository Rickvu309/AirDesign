import type { Kit } from "../../parts/define-part.js"
import type { PartSample, SampleNode } from "./sample.js"

const regions = ["North", "South", "West"]
const columnWidth = 120
const columnHeight = 92
const nodeWidth = 280
const padding = { t: 0, r: 0, b: 0, l: 0 }
const fixed = { w: "fixed", h: "fixed" } as const
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

const cases: readonly {
  readonly hard: string | undefined
  readonly props: Readonly<Record<string, string>>
  readonly values?: readonly string[]
}[] = [
  { hard: undefined, props: { look: "fill" }, values: ["42", "58", "37"] },
  {
    hard: "Long text",
    props: {
      look: "critical-task",
      taskId: "A1",
      task: "Revenue grew across all regions in the second half",
      duration: "4 days",
    },
  },
  { hard: "Empty text", props: { look: "fill" }, values: ["42", "", "37"] },
  { hard: "Number text", props: { look: "critical-task", taskId: "A1", task: "1,248.75", duration: "4 days" } },
]

function regionColumn(kit: Kit, region: string, value: string, focus: boolean): SampleNode {
  const label = (text: string, size: string) =>
    kit.part("label", { name: `${region} ${size}`, text, size, align: "center", fit: "hug" })
  return {
    type: "frame",
    name: `${region} column`,
    props: {
      box: box(0, 0, columnWidth, columnHeight),
      sizing: fixed,
      layout: { mode: "column", align: "top-center", gap: 6, padding: { ...padding, t: 16 } },
    },
    children: [
      ...(focus
        ? [
            kit.part(
              "highlight",
              { name: "Focus column", look: "fill" },
              { absolute: true as const, box: box(0, 0, columnWidth, columnHeight), sizing: fixed },
            ),
          ]
        : []),
      label(`**${region}**`, "caption"),
      ...(value === "" ? [] : [label(value, "regular")]),
    ],
  }
}

function focusTable(kit: Kit, values: readonly string[]): SampleNode {
  return {
    type: "frame",
    name: "Highlight in context",
    props: {
      box: box(0, 0, columnWidth * regions.length, columnHeight),
      sizing: fixed,
      layout: { mode: "row", align: "center-left", gap: 0, padding },
    },
    children: regions.map((region, index) => regionColumn(kit, region, values[index]!, index === 1)),
  }
}

function criticalTask(kit: Kit, props: Readonly<Record<string, string>>): SampleNode {
  const node = kit.part("highlight", { name: "Critical task", ...props })
  return {
    type: "frame",
    name: "Critical task width",
    props: {
      box: box(0, 0, nodeWidth, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", align: "top-left", gap: 0, padding },
    },
    children: [{ ...node, props: { ...node.props, sizing: { ...(node.props?.sizing as object), w: "fill" } } }],
  }
}

export function highlightSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, props, values }) =>
    [0, 1, 2].map((column) => ({
      hard,
      props,
      column,
      empty: hard === "Empty text",
      node: values ? focusTable(kit, values) : criticalTask(kit, props),
    })),
  )
}
