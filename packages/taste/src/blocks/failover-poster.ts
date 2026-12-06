import type { LayoutFrame } from "../block-tree.js"
import { joinLastWords } from "../last-words.js"
import { posterSizes } from "./poster-marks.js"
import type { Kit } from "../parts/define-part.js"
import { zoneLayout, type ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"
import { type PosterMark, zonePosterPage } from "./zone-poster-page.js"

type Refuse = (field: string, note: string) => never

export type FailoverPoster = {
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
}

const saysOf = (link: ZoneLink) => link.says?.trim() ?? ""

export function failoverPoster(
  { name, title, note, parts, bands, links, path, limits, frame, route, job, split, snug = false }: FailoverPoster,
  refuse: Refuse,
  kit: Kit,
): LayoutFrame {
  const cut = (field: string, reason: string): never => refuse(field, `${reason}. To fit it, ${split}`)
  const empty = parts.find(({ does }) => does.trim() === "")
  if (empty !== undefined) refuse("elements", `give ${empty.name} a does line, such as "${job}": poster cards show it`)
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
    ...(path.length < 2 ? [] : [{ mark: "step" as const, words: route }]),
  ]
  const drawn = links.map((link) =>
    onPath(link)
      ? { ...link, over: joinLastWords(link.over.trim()) }
      : saysOf(link) === ""
        ? link
        : { ...link, over: `${saysOf(link)}\n${link.over.trim()}` },
  )
  const sizes = posterSizes(kit)
  const clear = 2 * (sizes.inset + kit.number("{space.200}"))
  const least = sizes.gap + clear
  const snugWidth =
    layers.length * sizes.cardWidth +
    (layers.length - 1) * least +
    clear +
    (path.length < 2 ? 0 : sizes.stepsWidth + sizes.gap)
  return zonePosterPage(
    kit,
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
          zones: bands.map((each) => ({ name: each, icon: "" })),
          links: drawn,
          path,
          limits: { most: Math.max(layers.length, limits.layers), across: limits.across },
          growth: 1,
          form: "poster",
          cards: "labelled",
          refuse: (field, reason) => (/ px of /.test(reason) ? cut(field, reason) : refuse(field, reason)),
        },
        room,
      ).child,
    snug ? snugWidth : undefined,
  )
}
