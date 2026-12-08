import { type Child, drawBlock, noPadding } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"

export type IconEntry = { readonly icon: string; readonly words: string }

export function iconKey(kit: Kit, entries: readonly IconEntry[], near: number): readonly Child[] {
  const side = Math.ceil(kit.labelSize("M", "caption").h)
  return entries.map(({ icon, words }) =>
    drawBlock({
      type: "frame" as const,
      name: `Icon key: ${words}`,
      props: {
        sizing: { w: "hug" as const, h: "hug" as const },
        layout: { mode: "row" as const, gap: near, padding: noPadding, align: "center-left" as const },
      },
      children: [
        {
          type: "shape" as const,
          name: `Icon key icon: ${words}`,
          props: {
            box: { x: 0, y: 0, w: side, h: side, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed" as const, h: "fixed" as const },
            geometry: { kind: "icon" as const, name: icon },
          },
        },
        kit.part("label", { name: `Icon key label: ${words}`, text: words, size: "caption", fit: "hug" }),
      ],
    }),
  )
}
