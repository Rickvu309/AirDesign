import { type Child, type LayoutFrame, columnFrame, originBox, plotFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"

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
