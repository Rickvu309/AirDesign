import { drawBlock, type Child, type LayoutFrame, type Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { keysFor, type ZonePart } from "./zone-layout.js"
import { cardHeightOf, cardsFor } from "./zone-node-cards.js"
import { lineInLanes, type Channel } from "./zone-links.js"

const fixed = { w: "fixed", h: "fixed" } as const

export const rowBox = (w: number, h: number, x = 0, y = 0) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

export const rowPlace = (w: number, h: number, x: number, y: number): Place => ({
  box: rowBox(w, h, x, y),
  sizing: fixed,
  absolute: true,
})

export function serviceRow(parts: readonly ZonePart[], gap: number, kit: Kit, minimumHeight = 0) {
  const layers = parts.map(({ layer }) => layer.trim())
  const w = kit.number("{sizing.serviceCard.w}")
  const h = Math.max(minimumHeight, cardHeightOf(parts, w, kit))
  const name = keysFor(parts, layers)
  const shown = kit.icons === "none" ? parts.map((part) => ({ ...part, icon: "" })) : parts
  const x = (at: number) => at * (w + gap)
  return {
    cardW: w,
    cardH: h,
    w: x(parts.length - 1) + w,
    x,
    name,
    cards: (y: number) =>
      layers.flatMap((layer, at) =>
        cardsFor(
          shown,
          [],
          name,
          rowPlace(w, h, x(at), y),
          kit,
        )(layer).map((card): Child => {
          const text = card.props?.text
          return typeof text !== "object"
            ? card
            : drawBlock({
                type: card.type,
                name: card.name,
                props: { ...card.props, text: { ...text, resize: "fixed" } },
              })
        }),
      ),
  }
}

export function rowFrame(name: string, w: number, h: number, children: LayoutFrame["children"]): LayoutFrame {
  return {
    type: "frame",
    name,
    props: { box: rowBox(w, h), sizing: fixed, layout: { mode: "none" } },
    children,
  }
}

export function rowRoute(
  kit: Kit,
  props: Readonly<Record<string, unknown>>,
  channels: readonly Channel[],
  options?: Parameters<typeof lineInLanes>[2],
): Child {
  return lineInLanes(kit.part("arrow", props), channels, options)
}
