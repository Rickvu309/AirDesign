import { drawBlock, type Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { rowBox, rowPlace } from "./service-row.js"

type Service = {
  readonly key: string
  readonly name: string
  readonly role: string
  readonly technology: string
  readonly icon: string
  readonly lit: boolean
}

export type Anatomy = "spacious" | "compact"

const looks: Readonly<
  Record<
    Anatomy,
    {
      readonly name: "heading" | "heading-compact"
      readonly role: "body2" | "caption"
      readonly style: "body2" | "caption"
    }
  >
> = {
  spacious: { name: "heading", role: "body2", style: "body2" },
  compact: { name: "heading-compact", role: "caption", style: "caption" },
}

const packed = (icon: string) => icon.includes("/") && !icon.startsWith("lucide/")

function lines(kit: Kit, { name, role, technology }: Service, anatomy: Anatomy, width: number) {
  const look = looks[anatomy]
  return [
    {
      part: "Name",
      words: name.trim(),
      size: look.name,
      style: look.name === "heading" ? ("heading" as const) : ("body" as const),
      muted: false,
    },
    {
      part: "Role",
      words: role.trim(),
      size: look.role,
      style: look.style as "body2" | "caption" | "heading" | "body",
      muted: false,
    },
    { part: "Technology", words: technology.trim(), size: "caption", style: "caption" as const, muted: true },
  ]
    .filter(({ words }) => words !== "")
    .map((line) => ({
      ...line,
      h: Math.ceil(
        kit.labelSize(line.size === "heading-compact" ? `**${line.words}**` : line.words, line.style, width).h,
      ),
    }))
}

export function stackHeight(kit: Kit, service: Service, anatomy: Anatomy, width: number, tile: number) {
  const gap = kit.number("{space.100}")
  return tile + kit.number("{space.200}") + lines(kit, service, anatomy, width).reduce((sum, { h }) => sum + h + gap, 0)
}

export function serviceStack(
  kit: Kit,
  service: Service,
  anatomy: Anatomy,
  {
    center,
    top,
    width,
    tile,
    inset,
  }: {
    readonly center: number
    readonly top: number
    readonly width: number
    readonly tile: number
    readonly inset: number
  },
): readonly Child[] {
  const ink = service.lit && !packed(service.icon)
  const glyph = service.icon.trim() === "" ? "lucide/box" : service.icon.trim()
  const gap = kit.number("{space.100}")
  let y = top + tile + kit.number("{space.200}")
  const words = lines(kit, service, anatomy, width).map(({ part, words, size, muted, h }) => {
    const at = y
    y += h + gap
    return kit.part(
      "label",
      {
        name: part === "Name" ? `${service.key} words` : `${service.key} ${part.toLowerCase()}`,
        text: words,
        size,
        align: "center",
        ...(muted ? { emphasis: "muted" } : {}),
      },
      rowPlace(Math.round(width), h, Math.round(center - width / 2), Math.round(at)),
    )
  })
  return [
    drawBlock({
      type: "frame",
      name: service.key,
      props: {
        box: rowBox(tile, tile, Math.round(center - tile / 2), Math.round(top)),
        sizing: { w: "fixed", h: "fixed" },
        absolute: true,
        radius: "{radius.card}",
        fills: [{ kind: "solid", color: { var: ink ? "text" : "background" } }],
        ...(ink
          ? {}
          : {
              strokes: [
                {
                  kind: "solid",
                  color: { var: service.lit ? "accent1" : "text2" },
                  ...(service.lit ? {} : { opacity: "{opacity.400}" }),
                },
              ],
              stroke: { weight: service.lit ? "{stroke.regular}" : "{stroke.thin}", align: "inside", dash: "solid" },
            }),
        layout: { mode: "row", gap: 0, padding: { t: inset, r: inset, b: inset, l: inset }, align: "center-center" },
      },
      children: [
        {
          type: "shape",
          name: `${service.key} symbol`,
          props: {
            geometry: { kind: "icon", name: glyph.includes("/") ? glyph : `lucide/${glyph}` },
            sizing: { w: "fill", h: "fill" },
            ...(packed(glyph)
              ? {}
              : {
                  strokes: [{ kind: "solid", color: { var: ink ? "background" : "text" } }],
                  stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" },
                }),
          },
        },
      ],
    }),
    ...words,
  ]
}
