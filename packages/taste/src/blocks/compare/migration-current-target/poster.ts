import { zoneLook } from "../../../families/zones/index.js"
import { counts } from "../../../tree/index.js"
import { drawBlock, type Child, type LayoutFrame } from "../../../tree/index.js"
import { joinLastWords } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { place, posterSizes, posterText } from "../../../families/zones/index.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/index.js"
import { type PosterMark, zonePosterPage } from "../../../families/zones/index.js"

export const poster = counts({ zones: 5, perZone: 1, panel: 5, card: 320, row: 230 })

type Refuse = (field: string, note: string) => never

const boxOf = (child: Child | undefined) => {
  const box = child !== undefined && "props" in child && typeof child.props === "object" ? child.props?.box : undefined
  return typeof box === "object" &&
    typeof box.x === "number" &&
    typeof box.y === "number" &&
    typeof box.w === "number" &&
    typeof box.h === "number"
    ? { ...box, x: box.x, y: box.y, w: box.w, h: box.h }
    : undefined
}

export function migrationPoster(
  {
    title,
    parts,
    panels,
    marks,
  }: {
    readonly title: string
    readonly parts: readonly ZonePart[]
    readonly panels: readonly string[]
    readonly marks: readonly PosterMark[]
  },
  refuse: Refuse,
  kit: Kit,
): LayoutFrame {
  const cut = (field: string, reason: string): never =>
    refuse(field, `${reason}. To fit it, split it by functional zone and repeat the aligned Current and Target layout`)
  const columns = [...new Set(parts.map(({ layer }) => layer.trim()))]
  return zonePosterPage(
    zoneLook(kit),
    "Migration current and target poster",
    [{ text: title, size: "heading" }],
    marks,
    refuse,
    (room) => {
      const sizes = posterSizes(room)
      const overhang = room.number("{space.200}")
      const least = sizes.gap + 2 * (sizes.inset + overhang)
      const lift = sizes.heading + sizes.inset
      const rooms = sizes.page.h - lift
      const free = sizes.page.w - (columns.length - 1) * least - 2 * overhang
      const share = Math.min(poster.card, Math.floor(free / columns.length))
      const rows = Math.min(
        poster.row,
        Math.floor((rooms - 2 * (sizes.heading + sizes.inset + overhang) - sizes.gap - overhang) / panels.length),
      )
      const tuned: Kit = {
        ...room,
        number: (reference) =>
          reference === "{sizing.zonePoster.card.w}"
            ? share
            : reference === "{sizing.zonePoster.card.h}"
              ? rows
              : reference === "{sizing.zonePoster.h}"
                ? rooms
                : room.number(reference),
      }
      const { child } = zoneLayout(
        {
          anatomy: true,
          parts: parts.map((part) => ({ ...part, does: joinLastWords(part.does) })),
          zones: panels.map((name) => ({ name, icon: "" })),
          links: [],
          limits: { most: poster.zones, across: poster.perZone * panels.length },
          growth: 1,
          form: "poster",
          refuse: (field, reason) => (/ px of /.test(reason) ? cut(field, reason) : refuse(field, reason)),
        },
        tuned,
      )
      const bottom = Math.max(
        0,
        ...child.children.map((each) => {
          const box = boxOf(each)
          return box === undefined ? 0 : box.y + box.h
        }),
      )
      const headings = columns.flatMap((zone): readonly Child[] => {
        const first = parts.find(({ layer }) => layer.trim() === zone)
        const at = boxOf(child.children.find((each) => "name" in each && each.name === first?.name))
        return at === undefined
          ? []
          : [
              posterText(`Zone ${zone}`, `**${zone}**`, {
                x: at.x,
                y: 0,
                w: posterSizes(tuned).cardWidth,
                h: sizes.heading,
              }),
            ]
      })
      return drawBlock({
        type: "frame",
        name: "Migration comparison",
        props: { ...place({ x: 0, y: 0, w: sizes.page.w, h: lift + bottom }), layout: { mode: "none" } },
        children: [
          ...headings,
          { ...child, props: { ...child.props, ...place({ x: 0, y: lift, w: sizes.page.w, h: rooms }) } },
        ],
      })
    },
  )
}
