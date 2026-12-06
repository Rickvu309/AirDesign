import type { Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import {
  besideHeight,
  cardRoom,
  type CardText,
  iconBeside,
  labelled,
  labelledCaption,
  labelledWords,
  marked,
} from "./card-labels.js"
import type { KeyFor, ZonePart } from "./zone-layout.js"

export function cardHeightOf(
  parts: readonly ZonePart[],
  cardWidth: number,
  kit: Kit,
  reserveIcon = true,
  cards: CardText = "bracketed",
): number {
  const inset = kit.number("{part.node.inset.detail}")
  const iconSize = kit.number("{part.node.icon}")
  const iconGap = kit.number("{part.node.icon.gap}")
  return Math.max(
    ...parts.map(({ name, type, technology, does, icon = "" }) => {
      if (labelled(cards))
        return besideHeight(
          labelledCaption(
            { name, type, technology, does, icon },
            cardRoom(
              kit,
              cardWidth,
              marked(icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
              inset,
            ),
          ),
          cardWidth,
          { inset: inset, icon: marked(icon) ? iconSize : 0, gap: marked(icon) ? iconGap : 0 },
          kit,
        )
      const words = kit.labelSize(
        [`**${name.trim()}**`, `[${type}: ${technology}]`, does].join("\n"),
        "caption",
        cardWidth - 2 * inset,
      )
      const padded = words.h + 2 * inset
      return reserveIcon || icon.trim() !== "" ? padded + iconSize + iconGap : padded
    }),
  )
}

export function cardsFor(
  parts: readonly ZonePart[],
  path: readonly string[],
  keyFor: KeyFor,
  place: Place | ((name: string, offset: number) => Place),
  kit: Kit,
  cards: CardText = "bracketed",
  cardWidth?: number,
) {
  return (layer: string, offset = 0) =>
    parts
      .filter((each) => each.layer.trim() === layer)
      .map(({ name, type, technology, does, icon = "" }) => {
        const beside = labelled(cards)
        const node = kit.part(
          "node",
          {
            name: keyFor(name),
            text: name,
            ...(beside
              ? labelledWords(
                  { name, type, technology, does, icon },
                  cardWidth === undefined
                    ? undefined
                    : cardRoom(
                        kit,
                        cardWidth,
                        marked(icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
                        kit.number("{part.node.inset.detail}"),
                      ),
                )
              : { type, technology, does }),
            size: "detail",
            align: beside ? "left" : "center",
            emphasis: path.includes(name) ? "emphasised" : "default",
            icon: icon.trim(),
          },
          typeof place === "function" ? place(name, offset) : place,
        )
        return beside && marked(icon) ? iconBeside(node) : node
      })
}
