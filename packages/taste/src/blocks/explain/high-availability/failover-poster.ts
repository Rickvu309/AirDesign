import { zoneLook } from "../../../families/zones/index.js"
import { BlockPropertyError, quote } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import { joinLastWords } from "../../../tree/index.js"
import { posterSizes } from "../../../families/zones/index.js"
import type { Kit } from "../../../parts/index.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { type PosterMark, zonePosterPage } from "../../../families/zones/index.js"

type Refuse = (field: string, note: string) => never
type Traced = { readonly route: string; readonly faded: readonly string[] }

type FailoverPoster = {
  readonly name: string
  readonly title: string
  readonly note: string
  readonly parts: readonly ZonePart[]
  readonly bands: readonly string[]
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
  readonly limits: { readonly layers: number; readonly across: number }
  readonly frame: string
  readonly route: string
  readonly job: string
  readonly split: string
  readonly snug?: boolean
  readonly traced?: Traced
  readonly region?: string
  readonly group?: string
}

const saysOf = (link: ZoneLink) => link.says?.trim() ?? ""

export function failoverPoster(poster: FailoverPoster, refuse: Refuse, kit: Kit): LayoutFrame {
  if (poster.traced !== undefined)
    try {
      return failoverPage(poster, poster.traced, refuse, kit)
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
    }
  return failoverPage(poster, undefined, refuse, kit)
}

function failoverPage(
  {
    name,
    title,
    note,
    parts,
    bands,
    links,
    path,
    limits,
    frame,
    route,
    job,
    split,
    snug = false,
    region,
    group,
  }: FailoverPoster,
  traced: Traced | undefined,
  refuse: Refuse,
  kit: Kit,
): LayoutFrame {
  const cut = (field: string, reason: string): never => refuse(field, `${reason}. To fit it, ${split}`)
  const empty = parts.find(({ does }) => does.trim() === "")
  if (empty !== undefined)
    refuse("elements", `give ${quote(empty.name)} a does line, such as ${quote(job)}: poster cards show it`)
  const onPath = ({ from, to }: ZoneLink) => path.slice(1).some((next, at) => path[at] === from && next === to)
  const unsaid = links.find((link) => onPath(link) && saysOf(link) === "")
  if (unsaid !== undefined)
    refuse(
      "links",
      `use says to name what ${unsaid.from} to ${unsaid.to} does, as a verb phrase such as "Sends traffic to the healthy side"`,
    )
  const layers = [...new Set(parts.map(({ layer }) => layer.trim()))]
  const marks: readonly PosterMark[] = [
    { mark: "frame", words: frame },
    ...(path.length < 2
      ? []
      : [
          traced === undefined
            ? { mark: "step" as const, words: route }
            : { mark: "route" as const, words: traced.route },
        ]),
  ]
  const drawn = links.map((link) =>
    onPath(link) && traced === undefined
      ? { ...link, over: joinLastWords(link.over.trim()) }
      : saysOf(link) === ""
        ? link
        : { ...link, over: `${saysOf(link)}\n${link.over.trim()}` },
  )
  const snugWidth = (room: Kit) => {
    const sizes = posterSizes(room)
    const clear = 2 * (sizes.inset + room.number("{space.200}")) + (region === undefined ? 0 : 2 * sizes.inset)
    const said = Math.max(
      0,
      ...drawn.filter((link) => !onPath(link)).map(({ over }) => room.labelSize(over, "caption").w),
    )
    const least = Math.max(sizes.gap, Math.ceil(said) + 2 * sizes.labelInset) + clear
    return (
      layers.length * sizes.cardWidth +
      (layers.length - 1) * least +
      clear +
      (path.length < 2 ? 0 : sizes.stepsWidth + sizes.gap)
    )
  }
  const snugged = (room: Kit): Kit =>
    snug && traced === undefined
      ? {
          ...room,
          number: (reference) =>
            reference === "{sizing.zonePoster.w}"
              ? Math.min(room.number(reference), snugWidth(room))
              : room.number(reference),
        }
      : room
  return zonePosterPage(
    zoneLook(kit),
    name,
    [
      { text: title, size: "heading" },
      { text: note, size: "small" },
    ],
    marks,
    refuse,
    (room) =>
      zoneLayout(
        {
          parts,
          zones: [
            ...bands.map((each) => ({ name: each, icon: "" })),
            ...(group === undefined ? [] : [{ name: group, icon: "" }]),
          ],
          ...(region === undefined ? {} : { frame: region }),
          links: drawn,
          path,
          limits: { most: Math.max(layers.length, limits.layers), across: limits.across },
          growth: 1,
          form: "poster",
          ...(traced === undefined ? {} : { emphasisePath: true, poster: { faded: traced.faded } }),
          refuse: (field, reason) => (/ px of /.test(reason) ? cut(field, reason) : refuse(field, reason)),
        },
        snugged(room),
      ).child,
  )
}
