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
