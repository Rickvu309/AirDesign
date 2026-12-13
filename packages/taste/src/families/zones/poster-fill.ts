import type { Kit } from "../../parts/index.js"

const text = "{sizing.zonePoster.text}"
const wide = "{sizing.zonePoster.card.w}"
const grown = new Set([
  "{sizing.zonePoster.card.h}",
  "{sizing.zonePoster.icon}",
  "{sizing.zonePoster.iconAbove}",
  "{sizing.zonePoster.badge}",
  "{layout.zonePoster.gap}",
  "{layout.zonePoster.numberedGap}",
  "{layout.zonePoster.inset}",
  "{layout.zonePoster.heading}",
  "{layout.zonePoster.stepGutter}",
  "{layout.zonePoster.stepGap}",
  "{sizing.stageLayout.poster.cardInset}",
  "{sizing.stageLayout.poster.rowGap}",
  "{sizing.stageLayout.rowGap}",
  "{sizing.stageLayout.bandGap}",
])

function filledKit(kit: Kit, size: number, widen: number): Kit {
  const scale = size / kit.number(text)
  return {
    ...kit,
    number: (reference) =>
      reference === text
        ? size
        : reference === wide
          ? Math.round(kit.number(reference) * scale * widen)
          : grown.has(reference)
            ? kit.number(reference) * scale
            : kit.number(reference),
    labelSize: (words, style = "caption", width) => {
      if (style !== "caption") return kit.labelSize(words, style, width)
      const { w, h } = kit.labelSize(words, style, width === undefined ? undefined : width / scale)
      return { w: w * scale, h: h * scale }
    },
  }
}

export function posterFills(kit: Kit): readonly Kit[] {
  const sizes = [kit.number("{sizing.zonePoster.fill.most}"), kit.number("{sizing.zonePoster.fill.more}")]
  const widths = [
    kit.number("{sizing.zonePoster.fill.widest}"),
    kit.number("{sizing.zonePoster.fill.wider}"),
    kit.number("{sizing.zonePoster.fill.wide}"),
    1,
  ]
  return sizes.flatMap((size) => widths.map((widen) => filledKit(kit, size, widen)))
}

const tiles = new Set([
  "{sizing.zoneService.tile}",
  "{sizing.zoneService.compactTile}",
  "{sizing.zoneService.pad}",
  "{sizing.zoneService.rowGap}",
])

const grownBy = (kit: Kit, scale: number): Kit => ({
  ...kit,
  number: (reference) => (tiles.has(reference) ? Math.round(kit.number(reference) * scale) : kit.number(reference)),
})

export function slideFills(kit: Kit): readonly Kit[] {
  return ["{sizing.zoneService.fill.most}", "{sizing.zoneService.fill.more}"].map((scale) =>
    grownBy(kit, kit.number(scale as `{${string}}`)),
  )
}
