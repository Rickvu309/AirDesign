import type { Cell } from "./stage-wires.js"
import type { Kit } from "../parts/define-part.js"
import type { Place } from "../block-tree.js"
import {
  besideHeight,
  cardRoom,
  iconBeside,
  labelledCaption,
  labelledWords,
  marked,
} from "../families/labels/card-labels.js"
import type { ZonePart } from "./zone-layout.js"

export type CardStyle = {
  readonly tone?: "quiet" | "plain" | "light"
  readonly outline?: "solid" | "dashed"
  readonly emphasis?: "default" | "emphasised"
}

const fixed = { w: "fixed", h: "fixed" } satisfies Place["sizing"]

function place(x: number, y: number, w: number, h: number) {
  return { box: { x, y, w, h, rotation: 0, flipH: false, flipV: false }, sizing: fixed, absolute: true }
}

export function cardHeightOf(parts: readonly ZonePart[], cardWidth: number, least: number, kit: Kit) {
  const cardInset = kit.number("{part.node.inset.compact}")
  return Math.ceil(
    Math.max(
      least,
      ...parts.map(({ name, type, technology, does, icon }) =>
        besideHeight(
          labelledCaption(
            { name, type, technology, does, icon },
            cardRoom(
              kit,
              cardWidth,
              marked(icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
              cardInset,
            ),
          ),
          cardWidth,
          {
            inset: cardInset,
            icon: marked(icon) ? kit.number("{part.node.icon}") : 0,
            gap: marked(icon) ? kit.number("{part.node.icon.gap}") : 0,
          },
          kit,
        ),
      ),
    ),
  )
}

export function stageCard(
  { part }: Cell,
  keyFor: (name: string) => string,
  cardStyle: (part: ZonePart) => CardStyle,
  { x, y, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  kit: Kit,
) {
  const { name, icon } = part
  const node = kit.part(
    "node",
    {
      name: keyFor(name),
      text: name,
      ...labelledWords(
        part,
        cardRoom(
          kit,
          w,
          marked(icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
          kit.number("{part.node.inset.compact}"),
        ),
      ),
      icon: icon ?? "",
      size: "detail",
      inset: "compact",
      align: "left",
      ...cardStyle(part),
    },
    {
      ...place(x, y, w, h),
      sizing: { ...fixed, minH: h, maxH: h },
    },
  )
  return marked(icon) ? iconBeside(node) : node
}
