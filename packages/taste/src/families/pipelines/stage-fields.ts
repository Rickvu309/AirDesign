import type { Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { place, shifted } from "./stage-column.js"
import type { Cell } from "./stage-wires.js"

export type Field = { readonly name: string; readonly tab: string; readonly stages: readonly number[] }

export const fieldPad = (kit: Kit) => kit.number("{part.boundary.tab.field}")

export const tabHeight = (kit: Kit) => kit.number("{part.boundary.tab.height}") + fieldPad(kit)

function frameOf(child: Child) {
  const props = "props" in child ? (child.props as { readonly box?: { readonly x: number } } | undefined) : undefined
  return { x: props?.box?.x ?? 0, children: "children" in child ? ((child.children ?? []) as readonly Child[]) : [] }
}

export function fielded(
  columns: readonly (readonly Child[])[],
  fields: readonly Field[],
  {
    xs,
    widths,
    height,
  }: { readonly xs: readonly number[]; readonly widths: readonly number[]; readonly height: number },
  kit: Kit,
): readonly Child[] {
  const top = tabHeight(kit)
  const pad = fieldPad(kit)
  const owned = new Set(fields.flatMap(({ stages }) => stages))
  const loose = columns.flatMap((column, at) => (owned.has(at) ? [] : column))
  return [
    ...fields.flatMap(({ name, stages }) => {
      const x = xs[Math.min(...stages)]!
      const w = xs[Math.max(...stages)]! + widths[Math.max(...stages)]! - x
      const inside = stages.flatMap((stage) => {
        const [frame, ...cards] = columns[stage]!
        const { x: at, children } = frameOf(frame!)
        return [
          ...children.map((child) => shifted(child, at - x, -top)),
          ...cards.map((card) => shifted(card, -x, -top)),
        ]
      })
      return [
        kit.part(
          "boundary",
          { name, outline: "tab" },
          {
            ...place(x - pad, 0, w + 2 * pad, height),
            children: [
              {
                type: "frame",
                name: `${name} content`,
                props: { ...place(0, 0, w, height - top - pad), absolute: false, layout: { mode: "none" } },
                children: inside,
              },
            ],
          },
        ),
      ]
    }),
    ...loose,
  ]
}

export function edgePads(
  edges: readonly { readonly from: Cell; readonly to: Cell }[],
  stages: readonly string[],
  field: { readonly stages: readonly string[] } | undefined,
  kit: Kit,
): readonly [number, number] {
  const edged = new Set([
    ...edges.flatMap(({ from, to }) => [from, to]).flatMap((cell) => (cell.frame === true ? [cell.stage] : [])),
    ...stages.flatMap((stage, at) => (field?.stages.includes(stage) === true ? [at] : [])),
  ])
  return [edged.has(0) ? fieldPad(kit) : 0, edged.has(stages.length - 1) ? fieldPad(kit) : 0]
}
