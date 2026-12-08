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
} from "../families/labels/card-labels.js"
import type { KeyFor, ZonePart } from "./zone-layout.js"

export const shownName = ({ name, text = "" }: ZonePart) => (text.trim() === "" ? name : text)

export function cardHeightOf(
  parts: readonly ZonePart[],
  cardWidth: number,
  kit: Kit,
  reserveIcon = true,
  cards: CardText = "labelled",
): number {
  const inset = kit.number("{part.node.inset.detail}")
  const iconSize = kit.number("{part.node.icon}")
  const iconGap = kit.number("{part.node.icon.gap}")
  return Math.max(
    ...parts.map((part) => {
      const { type, technology, does, icon = "" } = part
      const name = shownName(part)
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
  cardWidth?: number,
  shaded: readonly string[] = [],
  cards: CardText = "labelled",
) {
  return (layer: string, offset = 0) =>
    parts
      .filter((each) => each.layer.trim() === layer)
      .map((part) => {
        const { name, type, technology, does, icon = "" } = part
        const shown = shownName(part)
        const beside = labelled(cards)
        const node = kit.part(
          "node",
          {
            name: keyFor(name),
            text: shown,
            ...(beside
              ? labelledWords(
                  { name: shown, type, technology, does, icon },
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
            emphasis: path.includes(name) || shaded.includes(name) ? "emphasised" : "default",
            ...(shaded.includes(name) ? { tone: "light" } : {}),
            icon: icon.trim(),
          },
          typeof place === "function" ? place(name, offset) : place,
        )
        return beside && marked(icon) ? iconBeside(node) : node
      })
}
