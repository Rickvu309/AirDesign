import { drawBlock, type Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

type Service = {
  readonly key: string
  readonly name: string
  readonly role: string
  readonly technology: string
  readonly icon: string
  readonly lit: boolean
}

export type TileSize = "spacious" | "hub"

const sides = { spacious: "{part.node.tile.spacious}", hub: "{part.node.tile.hub}" } as const

const place = (w: number, h: number, x: number, y: number) => ({
  box: {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.round(w),
    h: Math.round(h),
    rotation: 0,
    flipH: false,
    flipV: false,
  },
  sizing: { w: "fixed", h: "fixed" } as const,
  absolute: true,
})

function lines(kit: Kit, { key, name, role, technology }: Service, width: number) {
  return [
    { layer: `${key} name`, words: name.trim(), size: "heading", style: "heading" as const, muted: false },
    { layer: `${key} role`, words: role.trim(), size: "body2", style: "body2" as const, muted: false },
    { layer: `${key} technology`, words: technology.trim(), size: "caption", style: "caption" as const, muted: true },
  ]
    .filter(({ words }) => words !== "")
    .map((line) => ({
      ...line,
      h: Math.ceil(kit.labelSize(line.size === "heading" ? `**${line.words}**` : line.words, line.style, width).h),
    }))
}

export function tileOf(kit: Kit, service: Service, size: TileSize, width: number, least = 0) {
  const bare = kit.number("{part.node.tile.bare}") > 0
  const written = lines(kit, service, width)
  const words = 2 * Math.ceil(written.reduce((sum, { h }) => sum + h, 0) / 2)
  const wide = Math.min(
    width,
    Math.ceil(
      Math.max(
        ...written.map(
          ({ words: said, size, style }) => kit.labelSize(size === "heading" ? `**${said}**` : said, style).w,
        ),
      ),
    ) + kit.number("{space.100}"),
  )
  const side = kit.number(sides[size])
  const gap = kit.number("{part.node.tile.gap}")
  return bare
    ? { bare, side: Math.max(words, side, least), wide, below: 0 }
    : { bare, side, wide: side, below: gap + words }
}

export function serviceTile(
  kit: Kit,
  service: Service,
  size: TileSize,
  {
    center,
    axis,
    width,
    least,
  }: { readonly center: number; readonly axis: number; readonly width: number; readonly least: number },
): readonly Child[] {
  const { bare, side, wide } = tileOf(kit, service, size, width, least)
  const gap = kit.number("{part.node.tile.gap}")
  const written = lines(kit, service, width)
  const label = (line: (typeof written)[number], y: number) =>
    kit.part(
      "label",
      {
        name: line.layer,
        text: line.words,
        size: line.size,
        align: "center",
        ...(line.muted ? { emphasis: "muted" } : {}),
      },
      place(bare ? wide : width, line.h, bare ? 0 : center - width / 2, y),
    )
  const stacked = (top: number) =>
    written.map((line, at) => label(line, top + written.slice(0, at).reduce((sum, { h }) => sum + h, 0)))
  if (bare)
    return [
      drawBlock({
        type: "frame",
        name: service.key,
        props: { ...place(wide, side, center - wide / 2, axis - side / 2), layout: { mode: "none" } },
        children: stacked((side - written.reduce((sum, { h }) => sum + h, 0)) / 2),
      }),
    ]
  return [
    kit.part(
      "node",
      {
        name: service.key,
        text: " ",
        treatment: "service",
        icon: service.icon.trim() === "" ? "box" : service.icon.trim(),
        emphasis: service.lit ? "emphasised" : "default",
        tile: size,
      },
      place(side, side, center - side / 2, axis - side / 2),
    ),
    ...stacked(axis + side / 2 + gap),
  ]
}
