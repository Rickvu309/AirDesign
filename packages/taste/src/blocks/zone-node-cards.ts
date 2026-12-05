import type { Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { KeyFor, ZonePart } from "./zone-layout.js"

export function cardHeightOf(parts: readonly ZonePart[], cardWidth: number, kit: Kit, reserveIcon = true): number {
  const inset = kit.number("{part.node.inset.detail}")
  const iconSize = kit.number("{part.node.icon}")
  const iconGap = kit.number("{part.node.icon.gap}")
  return Math.max(
    ...parts.map(({ name, type, technology, does, icon = "" }) => {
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
) {
  return (layer: string, offset = 0) =>
    parts
      .filter((each) => each.layer.trim() === layer)
      .map(({ name, type, technology, does, icon = "" }) =>
        kit.part(
          "node",
          {
            name: keyFor(name),
            text: name,
            type,
            technology,
            does,
            size: "detail",
            align: "center",
            emphasis: path.includes(name) ? "emphasised" : "default",
            icon: icon.trim(),
          },
          typeof place === "function" ? place(name, offset) : place,
        ),
      )
}
