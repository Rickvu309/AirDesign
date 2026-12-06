const branchBox = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const branchFixed = { w: "fixed", h: "fixed" }
const branchChip = { w: 108, h: 64 }
const branchColumns = [
  { span: 228, wrap: true },
  { span: 240, wrap: true },
  { span: 388, wrap: false },
]

function branchLabelGap(node) {
  const text = node.props?.text
  if (typeof text !== "object" || text.chars === "") return node
  return { ...node, props: { ...node.props, text: { ...text, padding: { t: 0, r: 16, b: 0, l: 16 } } } }
}

export function branchSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Approved" })),
    { hard: "Long text", label: "Await address approval by QA" },
    { hard: "Empty text", label: "", route: "elbow" },
    {
      hard: "Number text",
      label: "1,248.75",
      weight: "cardinality",
      dash: "dash",
      fromCardinality: "exactly-one",
      toCardinality: "zero-or-many",
    },
  ]
  return cases.flatMap(({ hard, route = "straight", label, ...sample }) =>
    branchColumns.map(({ span, wrap }, column) => {
      const cardinality = sample.weight === "cardinality"
      const from = cardinality ? "Cart" : "Plan"
      const to = cardinality ? "Item" : "Ship"
      const written = hard === "Long text" && wrap ? "Await address\napproval by QA" : label
      const props = { from, to, route, ...sample, label: written }
      const elbow = route === "elbow"
      const height = elbow ? 136 : 104
      const fromY = elbow ? 64 : (height - branchChip.h) / 2
      const toY = elbow ? 8 : fromY
      const endpoint = (name, x, y) =>
        kit.part(
          "node",
          { name, text: name, size: "detail", inset: "default", align: "center" },
          { absolute: true, box: branchBox(x, y, branchChip.w, branchChip.h), sizing: branchFixed },
        )
      return {
        hard,
        column,
        props,
        empty: written === "",
        node: {
          type: "frame",
          name: "Branch and endpoints",
          props: {
            box: branchBox(0, 0, branchChip.w * 2 + span, height),
            sizing: branchFixed,
          },
          children: [
            endpoint(from, 0, fromY),
            endpoint(to, branchChip.w + span, toY),
            branchLabelGap(kit.part("branch", props)),
          ],
        },
      }
    }),
  )
}
