import { quote, advise } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { zonePosterPage } from "../../../families/zones/index.js"

type Refuse = (field: string, note: string) => never

type FailoverPoster = {
  readonly name: string
  readonly title: string
  readonly note: string
  readonly parts: readonly ZonePart[]
  readonly bands: readonly string[]
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
  readonly limits: { readonly layers: number; readonly across: number }
  readonly job: string
  readonly split: string
  readonly faded: readonly string[]
  readonly region?: string
}

const saysOf = (link: ZoneLink) => link.says?.trim() ?? ""

export function failoverPoster(
  { name, title, note, parts, bands, links, path, limits, job, split, faded, region }: FailoverPoster,
  refuse: Refuse,
  kit: Kit,
): LayoutFrame {
  const cut = (field: string, reason: string): never => refuse(field, `${reason}. To fit it, ${split}`)
  const empty = parts.find(({ does }) => does.trim() === "")
  if (empty !== undefined)
    advise(
      "elements",
      "block-form",
      `${quote(empty.name)} has no does line, and poster cards show one. Give it one, such as ${quote(job)}.`,
    )
  const onPath = ({ from, to }: ZoneLink) => path.slice(1).some((next, at) => path[at] === from && next === to)
  const unsaid = links.find((link) => onPath(link) && saysOf(link) === "")
  if (unsaid !== undefined)
    refuse(
      "links",
      `use says to name what ${unsaid.from} to ${unsaid.to} does, as a verb phrase such as "Sends traffic to the healthy side"`,
    )
  const layers = [...new Set(parts.map(({ layer }) => layer.trim()))]
  return zonePosterPage(
    kit,
    name,
    [
      { text: title, size: "heading" },
      { text: note, size: "small" },
    ],
    [],
    refuse,
    (room) =>
      zoneLayout(
        {
          parts,
          zones: bands.map((each) => ({ name: each, icon: "" })),
          ...(region === undefined ? {} : { frame: region }),
          links,
          path,
          limits: { most: Math.max(layers.length, limits.layers), across: limits.across, advised: true },
          growth: 1,
          form: "poster",
          emphasisePath: true,
          poster: { faded, sheet: true },
          refuse: (field, reason) => (/ px of /.test(reason) ? cut(field, reason) : refuse(field, reason)),
        },
        room,
      ).child,
  )
}
