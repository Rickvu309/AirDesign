import { type Child, type LayoutFrame, columnFrame, originBox, plotFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

export const trackCentre = 1 / 2

export const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export function scaleTrack(
  kit: Kit,
  x: { min: number; max: number },
  height: `{${string}}`,
  marks: readonly Child[],
): LayoutFrame {
  return plotFrame(
    "Scale",
    {
      box: originBox(0, height),
      sizing: { w: "fill", h: "fixed" },
      x: { kind: "linear", ...x },
      y: { kind: "linear", min: 0, max: 1 },
      padding: flat,
    },
    [kit.part("track", { name: "Track", emphasis: "muted" }, { plot: { y: trackCentre } }), ...marks],
  )
}

export function scaleColumn(
  name: string,
  width: `{${string}}`,
  height: `{${string}}`,
  children: readonly Child[],
): LayoutFrame {
  return columnFrame(
    name,
    { box: originBox(width, height), sizing: { w: "fixed", h: "hug" }, gap: "{space.200}", padding: flat },
    children,
  )
}

export type RowStack = {
  readonly height: number
  readonly y: { readonly kind: "linear"; readonly min: 0; readonly max: number }
  readonly at: (row: number) => number
  readonly across: (row: number, thickness: number) => readonly [number, number]
}

export function rowStack(heights: readonly number[], gap: number, before: (row: number) => number = () => 0): RowStack {
  const tops = heights.reduce<readonly number[]>(
    (done, _, row) => [...done, row === 0 ? before(0) : done[row - 1]! + heights[row - 1]! + gap + before(row)],
    [],
  )
  const height = Math.max(1, (tops.at(-1) ?? 0) + (heights.at(-1) ?? 0))
  const at = (row: number) => height - tops[row]! - heights[row]! / 2
  return {
    height,
    y: { kind: "linear", min: 0, max: height },
    at,
    across: (row, thickness) => [at(row) - thickness / 2, at(row) + thickness / 2],
  }
}
