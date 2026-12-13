import type { Kit } from "../../parts/index.js"
import { type ServiceWords, serviceFootprint, serviceSizes } from "../flows/index.js"
import { quote } from "../../tree/index.js"
import type { Zone, ZoneLink, ZonePart } from "../zones/index.js"

export type RowsLink = ZoneLink & { readonly dashed?: boolean; readonly emphasised?: boolean }

export type RowsInput = {
  readonly parts: readonly ZonePart[]
  readonly lit?: ReadonlySet<string>
  readonly fill?: number
  readonly fillHeight?: number | undefined
  readonly zones: readonly Zone[]
  readonly links: readonly RowsLink[]
  readonly limits: { readonly across: number; readonly cardWidth?: number }
  readonly gap: {
    readonly column: number
    readonly externalColumn?: number
    readonly row: number
    readonly people: number
    readonly side: number
    readonly label?: number
    readonly pad?: number
    readonly between?: number
    readonly labelRoom?: number
    readonly wideLabel?: number
    readonly spine?: number
  }
  readonly sideTop?: boolean
  readonly above?: boolean
  readonly snake?: boolean
  readonly upright?: boolean
  readonly plainTab?: boolean
  readonly roomy?: boolean
  readonly spines?: { readonly top?: string; readonly bottom?: string; readonly middle?: string }
  readonly refuse: (field: string, note: string) => never
}

export const person = ({ type }: ZonePart) => type.trim().toLowerCase() === "person"

export function bands(parts: readonly ZonePart[], zones: readonly Zone[], refuse: RowsInput["refuse"], above = false) {
  const names = new Set<string>()
  for (const { name, within } of zones) {
    const key = name.trim()
    if (key === "" || names.has(key)) refuse("zones", "give each boundary its own name")
    if (within?.trim()) refuse("zones", "put boundaries side by side and leave within empty")
    names.add(key)
  }
  for (const { name, type, does } of parts) {
    const key = name.trim()
    if (key === "" || names.has(key))
      refuse("elements", "give each part a name distinct from the other parts and boundaries")
    if (!type.trim() || !does.trim()) refuse("elements", `give ${quote(key)} a type and a short description`)
    names.add(key)
  }
  const enclosed = zones.map((zone) => {
    const members = parts.filter(({ layer }) => layer.trim() === zone.name.trim())
    if (members.length === 0) refuse("zones", `${quote(zone.name)} is empty. Put its parts in that boundary`)
    return { zone, members }
  })
  const outside = parts.filter(({ layer }) => !enclosed.some(({ zone }) => zone.name.trim() === layer.trim()))
  return above
    ? { enclosed, people: outside, side: [] }
    : { enclosed, people: outside.filter(person), side: outside.filter((part) => !person(part)) }
}

export function wordsOf({ name, does, technology }: ZonePart, kit: Kit): ServiceWords {
  const role = does.split("\n")[0]?.trim() ?? ""
  const told = [...does.split("\n").slice(1), technology]
    .map((line) => line.trim())
    .filter(Boolean)
    .join(", ")
  const level = kit.number("{sizing.rows.level}")
  return kit.number("{sizing.rows.short}") > 0
    ? { name, role: [role, told].filter(Boolean).join(", "), technology: "", short: true }
    : { name, role, technology: told, level }
}

export const besideTile = (kit: Kit) => {
  const { tile, gap } = serviceSizes(kit)
  return tile > 0 ? tile + gap : 0
}

export function cardHeight(part: ZonePart, width: number, kit: Kit, stacked = false) {
  const room = Math.max(1, (stacked ? width : width - besideTile(kit)) - kit.number("{space.050}"))
  return serviceFootprint(wordsOf(part, kit), kit, room, stacked).h
}

export function longestWord(parts: readonly ZonePart[], kit: Kit) {
  return Math.ceil(
    Math.max(
      ...parts.flatMap(({ name, does, technology }) => [
        ...name.split(/\s+/u).map((each) => kit.labelSize(`**${each}**`, "body").w),
        ...`${does} ${technology}`.split(/\s+/u).map((each) => kit.labelSize(each, "caption").w),
      ]),
    ),
  )
}

export function cardWidthOf(parts: readonly ZonePart[], kit: Kit, stacked = false) {
  if (parts.length === 0) return 0
  const text = Math.max(kit.number("{sizing.rows.text.w}"), longestWord(parts, kit))
  const most = stacked ? Math.max(text, serviceSizes(kit).tile) : besideTile(kit) + text
  return Math.min(
    most,
    Math.max(...parts.map((part) => serviceFootprint(wordsOf(part, kit), kit, undefined, stacked).w)),
  )
}
