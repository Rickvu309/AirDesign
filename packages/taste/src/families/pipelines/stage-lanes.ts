import type { Kit } from "../../parts/index.js"
import type { Cell } from "./stage-wires.js"

type Skip = {
  readonly boundary: number
  readonly from: number
  readonly to: number
  readonly top: number
  readonly bottom: number
}
type Drop = { readonly name: string; readonly from: Cell; readonly to: Cell }

export function headingWidth(names: readonly string[], gap: number, kit: Kit) {
  if (names.length === 0) return 0
  return Math.ceil(Math.max(...names.map((name) => kit.labelSize(name, "label").w))) + gap
}

const at = (x: number, y: number, w: number, h: number) => ({
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  sizing: { w: "fixed", h: "fixed" } as const,
  absolute: true,
})

function rulesOf(
  rows: readonly { readonly top: number; readonly bottom: number }[],
  { width, gap, skips }: { readonly width: number; readonly gap: number; readonly skips: readonly Skip[] },
  weight: number,
  kit: Kit,
) {
  return rows.slice(1).flatMap((next, index) => {
    const boundary = index + 1
    const y = (rows[index]!.bottom + next.top) / 2
    return segmentsOf(
      boundary,
      skips.filter(({ top, bottom }) => y >= top && y <= bottom),
      width,
      gap,
    ).map(([from, to], part) =>
      kit.part(
        "reference-line",
        { name: `Lane rule ${String(boundary)}.${String(part + 1)}`, treatment: "axis" },
        at(from, y - weight / 2, to - from, weight),
      ),
    )
  })
}

function segmentsOf(boundary: number, skips: readonly Skip[], width: number, gap: number) {
  const segments: [number, number][] = []
  let start = 0
  for (const { from, to } of skips.filter((skip) => skip.boundary === boundary).toSorted((a, b) => a.from - b.from)) {
    if (to <= start) continue
    segments.push([start, Math.max(start, from)])
    start = to
  }
  segments.push([start, width])
  return segments.filter(([from, to]) => to - from > 2 * gap)
}

export function laneNamesOf(
  {
    names,
    starts,
    slots,
    rules,
    labelWidth,
    cardHeight,
    gap,
    drops,
    labels,
    cardY,
    xs,
    widths,
    clearance,
  }: {
    readonly names: readonly string[]
    readonly starts: readonly number[]
    readonly slots: readonly number[]
    readonly rules: boolean
    readonly labelWidth: number
    readonly cardHeight: number
    readonly gap: number
    readonly drops: readonly Drop[]
    readonly labels: ReadonlyMap<string, string>
    readonly cardY: (cell: Cell) => number
    readonly xs: readonly number[]
    readonly widths: readonly number[]
    readonly clearance: number
  },
  kit: Kit,
) {
  const lanes = names.map((name, row) =>
    kit.part(
      "label",
      { name: `Lane ${String(row + 1)}`, text: name, size: "small", weight: "bold", alignV: "center" },
      at(0, starts[row]!, labelWidth, cardHeight),
    ),
  )
  if (!rules) return lanes
  const skips = drops.flatMap(({ name, from, to }) => {
    const label = kit.labelSize(labels.get(name)!)
    const middle = (cardY(from) + cardHeight + cardY(to)) / 2
    const centre = xs[from.stage]! + widths[from.stage]! / 2
    return names
      .map((_, row) => row)
      .filter((row) => row > from.row && row <= to.row)
      .flatMap((boundary) => [
        { boundary, from: centre - clearance, to: centre + clearance, top: -Infinity, bottom: Infinity },
        {
          boundary,
          from: centre - label.w / 2 - clearance,
          to: centre + label.w / 2 + clearance,
          top: middle - label.h / 2 - clearance,
          bottom: middle + label.h / 2 + clearance,
        },
      ])
  })
  const rows = starts.map((top, row) => ({ top, bottom: top + slots[row]! * (cardHeight + gap) - gap }))
  return [
    ...lanes,
    ...rulesOf(
      rows,
      { width: xs.at(-1)! + widths.at(-1)!, gap: clearance, skips },
      kit.number("{part.reference-line.weight}"),
      kit,
    ),
  ]
}
