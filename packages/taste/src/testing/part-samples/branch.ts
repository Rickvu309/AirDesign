import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

const branchBox = (x: number, y: number, w: number, h: number) => ({
  x,
  y,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})
const branchFixed = { w: "fixed", h: "fixed" } as const
const branchChip = { w: 84, h: 64 }
const branchColumns = [
  { width: 444, wrap: true },
  { width: 456, wrap: true },
  { width: 604, wrap: false },
]

function branchLabelGap(node: SampleNode): SampleNode {
  const text = node.props?.["text"] as { readonly chars: string } | string | undefined
  if (typeof text !== "object" || text.chars === "") return node
  return { ...node, props: { ...node.props, text: { ...text, padding: { t: 0, r: 16, b: 0, l: 16 } } } }
}

export function branchSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & {
    readonly label: string
    readonly route?: string
    readonly weight?: string
    readonly dash?: string
    readonly fromCardinality?: string
    readonly toCardinality?: string
  })[] = [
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
    branchColumns.map(({ width, wrap }, column) => {
      const cardinality = sample.weight === "cardinality"
      const from = cardinality ? "Cart" : "Plan"
      const to = cardinality ? "Item" : "Ship"
      const written = hard === "Long text" && wrap ? "Await address\napproval by QA" : label
      const props = { from, to, route, ...sample, label: written }
      const elbow = route === "elbow"
      const height = elbow ? 136 : 104
      const fromY = elbow ? 64 : (height - branchChip.h) / 2
      const toY = elbow ? 8 : fromY
      const endpoint = (name: string, x: number, y: number) =>
        kit.part(
          "node",
          { name, text: name, size: "detail", inset: "default", align: "center" },
          { absolute: true as const, box: branchBox(x, y, branchChip.w, branchChip.h), sizing: branchFixed },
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
            box: branchBox(0, 0, width, height),
            sizing: branchFixed,
          },
          children: [
            endpoint(from, 0, fromY),
            endpoint(to, width - branchChip.w, toY),
            branchLabelGap(kit.part("branch", props)),
          ],
        },
      }
    }),
  )
}
