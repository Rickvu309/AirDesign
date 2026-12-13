import { counts, quote } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { keysFor, layersOf, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { zonePosterPage } from "../../../families/zones/index.js"
import { posterLayout } from "./hub-sheet.js"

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
  const layers = layersOf(elements, { most: poster.layers, across: poster.across }, refuse)
  const rank = new Map(layers.map((layer, at) => [layer, at]))
  const networks = [hub, ...spokes]
  const bands = networks.map((name) => {
    const ranks = elements.filter(({ zone }) => zone?.trim() === name).map(({ layer }) => rank.get(layer.trim()) ?? 0)
    return { name, low: Math.min(...ranks), high: Math.max(...ranks) }
  })
  const keyFor = keysFor(
    elements,
    layers,
    networks.map((name) => ({ name, icon: "" })),
  )
  return zonePosterPage(
    kit,
    "Hub and spoke network poster",
    [{ text: title, size: "heading" }],
    [],
    refuse,
    (room) =>
      posterLayout(
        {
          members: layers.map((name) => ({ kind: "layer" as const, name })),
          parts: elements,
          bands,
          links,
          path,
          emphasise: true,
          frame: `Route table of ${source}: ${route}`,
          keyFor,
          refuse: (field, note) => (/ px of /.test(note) ? split(field, note) : refuse(field, note)),
        },
        room,
      ).child,
  )
}
