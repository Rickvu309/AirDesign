import { zoneLook } from "../../../families/zones/index.js"
import { counts, type Item, quote } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import { joinLastWords } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { alternative, bandwidth, cloud, gateway, onPremises, refuse } from "./hybrid-rules.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { type PosterMark, sharedTransport, zonePosterPage } from "../../../families/zones/index.js"

export const poster = counts({ estates: 3, layers: 4, across: 4, parts: 10, frames: 10, links: 10, path: 4 })

type Zone = Item<"name" | "icon", "within">
type Input = {
  readonly title: string
  readonly elements: readonly ZonePart[]
  readonly zones: readonly Zone[]
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
}

const split = (field: string, note: string): never =>
  refuse(
    field,
    `${note}. To fit it, split it into two diagrams at the provider location and repeat the gateway in both`,
  )

function estatesOf(zones: readonly Zone[]) {
  const outer = zones.filter(({ within }) => !within?.trim())
  const left = outer.filter(({ name }) => onPremises.test(name))
  const right = outer.filter(({ name }) => !onPremises.test(name) && cloud.test(name))
  const between = outer.filter(({ name }) => !onPremises.test(name) && !cloud.test(name))
  if (left.length !== 1) refuse("zones", `name one top-level On-premises estate. ${alternative}`)
  if (right.length !== 1) refuse("zones", `name one top-level Cloud estate. ${alternative}`)
  if (between.length > poster.estates - 2)
    refuse(
      "zones",
      `give the two estates and at most one provider location as top-level zones, and set within on every other frame. ${alternative}`,
    )
  return [left[0]!, ...between, right[0]!]
}

function saysOf(link: ZoneLink) {
  return link.says?.trim() ?? ""
}

export function hybridPoster({ title, elements, zones, links, path }: Input, kit: Kit): LayoutFrame {
  if (zones.length < 2 || zones.length > poster.frames)
    split("zones", `the poster takes two to ${String(poster.frames)} named frames`)
  if (elements.length > poster.parts) split("elements", `the poster takes up to ${String(poster.parts)} parts`)
  if (links.length > poster.links) split("links", `the poster takes up to ${String(poster.links)} links`)
  const estates = estatesOf(zones)
  const byZone = new Map(zones.map((zone) => [zone.name.trim(), zone]))
  const estateOf = (layer: string) => {
    const seen = new Set<string>()
    for (let at = layer; !seen.has(at);) {
      seen.add(at)
      const zone = byZone.get(at)
      if (zone === undefined) refuse("elements", `name the zone for layer ${quote(layer)} in zones`)
      if (!zone.within?.trim()) return at
      at = zone.within.trim()
    }
    return refuse("zones", `place ${quote(layer)} inside an estate without a cycle in within`)
  }
  const homeOf = new Map(elements.map(({ name, layer }) => [name.trim(), estateOf(layer.trim())]))
  const provider = estates.length === poster.estates ? estates[1]!.name.trim() : undefined
  if (provider !== undefined) {
    const inside = elements.filter(({ layer }) => estateOf(layer.trim()) === provider)
    if (
      new Set(inside.map(({ layer }) => layer.trim())).size > 1 ||
      zones.some(({ within }) => within?.trim() === provider)
    )
      refuse("zones", `keep ${provider} to one layer of parts with no frames inside it. ${alternative}`)
  }
  const ordered = estates.flatMap(({ name }) =>
    elements
      .filter(({ layer }) => estateOf(layer.trim()) === name.trim())
      .map((part) => (name.trim() === provider ? { ...part, layer: `${provider} column`, zone: provider } : part)),
  )
  for (const { name } of estates)
    if (![...homeOf.values()].includes(name.trim())) refuse("elements", `give ${quote(name)} a part. ${alternative}`)
  const empty = ordered.find(({ does }) => does.trim() === "")
  if (empty !== undefined)
    refuse("elements", `give ${quote(empty.name)} a does line, such as "Primary route to AWS": poster cards show it`)
  const byName = new Map(ordered.map((part) => [part.name.trim(), part]))
  const transport = links.filter(({ from, to }) => {
    for (const name of [from, to])
      if (!byName.has(name.trim())) refuse("links", `${name} is no part: add it to elements, or fix its spelling`)
    return homeOf.get(from.trim()) !== homeOf.get(to.trim())
  })
  if (transport.length === 0)
    refuse(
      "links",
      `join the estates with a transport link between gateways, with its bandwidth in over. ${alternative}`,
    )
  for (const { from, to, over } of transport) {
    for (const name of [from, to])
      if (!gateway.test(byName.get(name.trim())!.type))
        refuse("links", `${quote(name)} needs a terminating gateway, router or VPN device in elements. ${alternative}`)
    if (!bandwidth.test(over))
      refuse("links", `give ${quote(from)} to ${quote(to)} its bandwidth in Mbps or Gbps in over. ${alternative}`)
    if (!/\p{L}/u.test(over.replace(bandwidth, "")))
      refuse("links", `name the circuit or tunnel for ${quote(from)} to ${quote(to)} in over. ${alternative}`)
  }
  if (path.length === 1 || path.length > poster.path || (transport.length > 1 && path.length === 0))
    refuse("path", "give the parts of the normal route in order, two to four. A single link can leave path empty")
  const onPath = ({ from, to }: ZoneLink) => path.slice(1).some((next, at) => path[at] === from && next === to)
  for (const link of links.filter(onPath)) {
    if (saysOf(link) === "")
      refuse(
        "links",
        `use says to name what ${quote(link.from)} to ${quote(link.to)} does, as a verb phrase such as "Carries normal traffic"`,
      )
  }
  for (const link of transport.filter((each) => !onPath(each) && transport.length > 1))
    if (saysOf(link) === "")
      refuse("links", `use says to say when traffic uses ${quote(link.from)} to ${quote(link.to)}`)
  const drawn = links.map((link) =>
    onPath(link)
      ? { ...link, over: joinLastWords(link.over.trim()) }
      : transport.includes(link) && saysOf(link) !== ""
        ? { ...link, over: `${saysOf(link)}\n${link.over.trim()}` }
        : link,
  )
  const shared = sharedTransport(links.filter((link) => !onPath(link) && !transport.includes(link)))
  const marks: readonly PosterMark[] = [
    { mark: "frame", words: "Dashed frame: estate, provider or network" },
    ...(shared === undefined ? [] : [{ mark: "line" as const, words: `Unlabelled line: ${shared}` }]),
    ...(path.length < 2 ? [] : [{ mark: "step" as const, words: "Numbered step on the normal route" }]),
  ]
  return zonePosterPage(
    zoneLook(kit),
    "Hybrid connectivity poster",
    [{ text: title, size: "heading" }],
    marks,
    refuse,
    (room) =>
      zoneLayout(
        {
          anatomy: true,
          parts: ordered,
          zones,
          links: drawn,
          path,
          limits: { most: poster.layers, across: poster.across },
          growth: 1,
          form: "poster",
          spread: true,
          poster: shared === undefined ? {} : { unlabelled: shared },
          refuse: (field, note) => (/ px of /.test(note) ? split(field, note) : refuse(field, note)),
        },
        room,
      ).child,
  )
}
