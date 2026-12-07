const regions = ["North", "South", "West"]
const columnWidth = 120
const columnHeight = 92
const nodeWidth = 292
const padding = { t: 0, r: 0, b: 0, l: 0 }
const fixed = { w: "fixed", h: "fixed" }
const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

const cases = [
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

function regionColumn(kit, region, value, focus) {
  const label = (text, size) =>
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
              { absolute: true, box: box(0, 0, columnWidth, columnHeight), sizing: fixed },
            ),
          ]
        : []),
      label(`**${region}**`, "caption"),
      ...(value === "" ? [] : [label(value, "regular")]),
    ],
  }
}

function focusTable(kit, values) {
  return {
    type: "frame",
    name: "Highlight in context",
    props: {
      box: box(0, 0, columnWidth * regions.length, columnHeight),
      sizing: fixed,
      layout: { mode: "row", align: "center-left", gap: 0, padding },
    },
    children: regions.map((region, index) => regionColumn(kit, region, values[index], index === 1)),
  }
}

function criticalTask(kit, props) {
  const node = kit.part("highlight", { name: "Critical task", ...props })
  return {
    type: "frame",
    name: "Critical task width",
    props: {
      box: box(0, 0, nodeWidth, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", align: "top-left", gap: 0, padding },
    },
    children: [{ ...node, props: { ...node.props, sizing: { ...node.props.sizing, w: "fill" } } }],
  }
}

export function highlightSpecimens(kit) {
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
