import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"

export const trackCentre = 1 / 2

export const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export function scaleTrack(
  kit: Kit,
  x: { min: number; max: number },
  height: `{${string}}`,
  marks: readonly Child[],
): LayoutFrame {
  return {
    type: "frame",
    name: "Scale",
    props: {
      box: { x: 0, y: 0, w: 0, h: height, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      layout: {
        mode: "plot",
        x: { kind: "linear", ...x },
        y: { kind: "linear", min: 0, max: 1 },
        padding: flat,
      },
    },
    children: [kit.part("track", { name: "Track", emphasis: "muted" }, { plot: { y: trackCentre } }), ...marks],
  }
}

export function scaleColumn(
  name: string,
  width: `{${string}}`,
  height: `{${string}}`,
  children: readonly Child[],
): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      box: { x: 0, y: 0, w: width, h: height, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: "{space.200}", padding: flat, align: "top-left" },
    },
    children,
  }
}
