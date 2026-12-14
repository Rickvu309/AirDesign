import type { Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { place } from "../zones/index.js"

export function zoneColumn(
  title: string,
  { x, w, h }: { readonly x: number; readonly w: number; readonly h: number },
  contentY: number,
  cards: readonly Child[],
  kit: Kit,
) {
  const ownInset = kit.number("{part.boundary.zone.inset}")
  return kit.part(
    "boundary",
    { name: title, outline: "zone" },
    {
      ...place({ x, y: 0, w, h }),
      absolute: true,
      children: [
        {
          type: "frame",
          name: `${title} column`,
          props: {
            ...place({ x: 0, y: 0, w: w - 2 * ownInset, h: h - contentY - ownInset }),
            absolute: false,
            layout: { mode: "none" },
          },
          children: cards,
        },
      ],
    },
  )
}
