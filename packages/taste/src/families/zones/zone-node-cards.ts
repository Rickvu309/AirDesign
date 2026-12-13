import type { Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import {
  besideHeight,
  cardRoom,
  type CardText,
  iconBeside,
  labelled,
  labelledCaption,
  labelledWords,
  marked,
} from "../labels/index.js"
import type { KeyFor, ZonePart } from "./zone-layout.js"

export const shownName = ({ name, text = "" }: ZonePart) => (text.trim() === "" ? name : text)

export function cardHeightOf(
  parts: readonly ZonePart[],
  cardWidth: number,
  kit: Kit,
  reserveIcon = true,
  cards: CardText = "labelled",
  tiled = false,
): number {
  const inset = kit.number("{part.node.inset.detail}")
  const iconSize = kit.number(cards === "symbol" ? "{part.node.symbol}" : "{part.node.icon}")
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
        (cards !== "bracketed"
          ? [`**${name.trim()}**`, does, [type, technology].filter(Boolean).join(", ")]
          : [`**${name.trim()}**`, `[${type}: ${technology}]`, does]
        )
          .filter(Boolean)
          .join("\n"),
        "caption",
        cardWidth - 2 * inset,
      )
      const padded = words.h + 2 * inset + (cards === "symbol" ? kit.number("{space.200}") : 0)
      const badge = tiled && cards === "symbol" ? 2 * (kit.number("{space.250}") - inset) : 0
      return reserveIcon || icon.trim() !== "" ? padded + iconSize + iconGap + badge : padded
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
  tiled = false,
) {
  return (layer: string, offset = 0) =>
    parts
      .filter((each) => each.layer.trim() === layer)
      .map((part) => {
        const { name, type, technology, does, icon = "" } = part
        const shown = shownName(part)
        const beside = labelled(cards) || (cardWidth === undefined && marked(icon))
        const node = kit.part(
          "node",
          {
            name: keyFor(name),
            text: shown,
            ...(labelled(cards)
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
              : { type, technology, does, detail: cards === "bracketed" ? "description" : cards }),
            size: "detail",
            ...(tiled ? { treatment: "tile" } : {}),
            align: beside || (cards === "service" && cardWidth === undefined) ? "left" : "center",
            emphasis: path.includes(name) || shaded.includes(name) ? "emphasised" : "default",
            ...(cards === "symbol" || cards === "compact-symbol" || cards === "service"
              ? { tone: cards !== "service" || shaded.includes(name) ? "quiet" : "plain" }
              : shaded.includes(name)
                ? { tone: "light" }
                : {}),
            icon: icon.trim(),
          },
          typeof place === "function" ? place(name, offset) : place,
        )
        return beside && marked(icon) ? iconBeside(node) : node
      })
}
