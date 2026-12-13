import { zoneLook } from "../../../families/zones/index.js"
import { counts, quote } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { type PosterMark, sharedTransport, zonePosterPage } from "../../../families/zones/index.js"

export const poster = counts({ layers: 3, across: 6, parts: 10, spokes: 6, links: 12, path: 3 })

type Refuse = (field: string, note: string) => never
type Input = {
  readonly title: string
  readonly elements: readonly ZonePart[]
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
  readonly route: string
  readonly hub: string
  readonly spokes: readonly string[]
  readonly source: string
}

export function hubPoster(
  { title, elements, links, path, route, hub, spokes, source }: Input,
  refuse: Refuse,
  kit: Kit,
): LayoutFrame {
  const split = (field: string, note: string): never =>
    refuse(field, `${note}. To fit it, split it into two diagrams, one per group of spokes, and repeat the hub in both`)
  if (elements.length > poster.parts) split("elements", `the poster takes up to ${String(poster.parts)} parts`)
  if (links.length > poster.links) split("links", `the poster takes up to ${String(poster.links)} links`)
  const empty = elements.find(({ does }) => does.trim() === "")
  if (empty !== undefined)
    refuse("elements", `give ${quote(empty.name)} a does line, such as "Inspects spoke traffic": poster cards show it`)
  const unsaid = links.find(
    ({ from, to, says }) => path.slice(1).some((next, at) => path[at] === from && next === to) && !says?.trim(),
  )
  if (unsaid !== undefined)
    refuse(
      "links",
      `use says to name what ${unsaid.from} to ${unsaid.to} does, as a verb phrase such as "Sends shop requests"`,
    )
  const shared = sharedTransport(links)
  const marks: readonly PosterMark[] = [
    { mark: "frame", words: "Dashed frame: virtual network (VNet)" },
    ...(shared === undefined ? [] : [{ mark: "line" as const, words: `Unlabelled line: ${shared}` }]),
    { mark: "route", words: "Thick line: the route" },
  ]
  return zonePosterPage(
    zoneLook(kit),
    "Hub and spoke network poster",
    [
      { text: title, size: "heading" },
      { text: `Route table of ${source}: ${route}`, size: "small" },
    ],
    marks,
    refuse,
    (room) =>
      zoneLayout(
        {
          anatomy: true,
          parts: elements,
          zones: [hub, ...spokes].map((name) => ({ name, icon: "" })),
          links,
          path,
          limits: { most: poster.layers, across: poster.across },
          growth: 1,
          form: "poster",
          emphasisePath: true,
          poster: { labelsOnLine: true, ...(shared === undefined ? {} : { unlabelled: shared }) },
          refuse: (field, note) => (/ px of /.test(note) ? split(field, note) : refuse(field, note)),
        },
        room,
      ).child,
  )
}
