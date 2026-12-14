import type { ZoneLink } from "./zone-links.js"
import type { Band } from "./zone-bands.js"
import type { Member } from "./zone-column-room.js"
import type { KeyFor, Refuse, ZonePart } from "./zone-layout.js"

export type SheetInput = {
  readonly shaded?: readonly string[]
  readonly frame?: string
  readonly members: readonly Member[]
  readonly bands?: readonly Band[]
  readonly within?: ReadonlyMap<string, string>
  readonly emphasise?: boolean
  readonly spread?: boolean
  readonly cards?: string
  readonly parts: readonly ZonePart[]
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
  readonly keyFor: KeyFor
  readonly refuse: Refuse
}

export type Zoned = { readonly name: string; readonly layers: readonly string[] }

export function flatten(members: readonly Member[], layers: string[] = [], zones: Zoned[] = []) {
  for (const member of members) {
    if (member.kind === "layer") {
      layers.push(member.name)
      continue
    }
    const start = layers.length
    flatten(member.children, layers, zones)
    zones.push({ name: member.name, layers: layers.slice(start) })
  }
  return { layers, zones }
}

export function rowsOf(columns: readonly (readonly ZonePart[])[], bands: readonly Band[], lit: ReadonlySet<string>) {
  const rows = new Map<string, number>()
  const multi = bands.filter(({ low, high }) => high > low)
  if (multi.length > 0) {
    const bandRow = (part: ZonePart) => multi.findIndex(({ name }) => name === part.zone?.trim())
    const litRow = columns.flat().find((part) => lit.has(part.name) && bandRow(part) >= 0)
    const hero = litRow === undefined ? (multi.length - 1) / 2 : bandRow(litRow)
    for (const column of columns) {
      const taken = new Set<number>()
      for (const part of column) {
        let row = bandRow(part) < 0 ? hero : bandRow(part)
        while (taken.has(row)) row += 1
        taken.add(row)
        rows.set(part.name, row)
      }
    }
    return { rows, count: Math.max(multi.length, ...[...rows.values()].map((row) => Math.floor(row) + 1)) }
  }
  const count = Math.max(...columns.map((column) => column.length))
  const hero = Math.floor((count - 1) / 2)
  for (const column of columns) {
    const shining = column.find((part) => lit.has(part.name))
    if (shining === undefined) {
      column.forEach((part, at) => rows.set(part.name, (count - column.length) / 2 + at))
      continue
    }
    rows.set(shining.name, hero)
    const rest = column.filter((part) => part !== shining)
    const near = Array.from({ length: 2 * count }, (_, at) => hero + (at % 2 === 0 ? 1 : -1) * Math.ceil((at + 1) / 2))
    const free =
      column.length === count
        ? Array.from({ length: count }, (_, at) => at).filter((row) => row !== hero)
        : near.filter((row) => row >= 0 && row < count)
    rest.forEach((part, at) => rows.set(part.name, free[at]!))
  }
  return { rows, count }
}

export const technologyOf = ({ type, technology }: ZonePart) =>
  [...new Set([type.trim(), technology.trim()].filter((each) => each !== ""))].join(", ")

const own = (part: ZonePart) => part.layer.trim()

export function columnsOf(given: readonly string[], parts: readonly ZonePart[], links: readonly ZoneLink[]) {
  const behind = (part: ZonePart, seen: ReadonlySet<string> = new Set()): number => {
    const before = links.flatMap(({ from, to }) => {
      const source = parts.find(({ name }) => name === from)
      return to === part.name && source !== undefined && own(source) === own(part) ? [source] : []
    })
    const onward = links.some(({ from, to }) => {
      const target = parts.find(({ name }) => name === to)
      return from === part.name && target !== undefined && own(target) !== own(part)
    })
    const next = new Set([...seen, part.name])
    return before.length === 0 || !onward
      ? 0
      : 1 + Math.max(...before.map((source) => (next.has(source.name) ? 0 : behind(source, next))))
  }
  const layers = given.flatMap((layer) => {
    const furthest = Math.max(0, ...parts.filter((part) => own(part) === layer).map((part) => behind(part)))
    return Array.from({ length: furthest + 1 }, () => layer)
  })
  const columns = layers.map((layer, at) =>
    parts.filter((part) => own(part) === layer && behind(part) === at - layers.indexOf(layer)),
  )
  return { layers, columns }
}

export const inside = (small: ReadonlySet<string>, big: ReadonlySet<string>) =>
  small.size < big.size && [...small].every((name) => big.has(name))

export const crosses = (one: ReadonlySet<string>, two: ReadonlySet<string>) =>
  [...one].some((name) => two.has(name)) && !inside(one, two) && !inside(two, one) && one.size !== two.size

export function hubOf(parts: readonly ZonePart[], links: readonly ZoneLink[], columnOf: ReadonlyMap<string, number>) {
  const degree = (name: string) => links.filter(({ from, to }) => from === name || to === name).length
  const fans = (part: ZonePart) => {
    const reached = links.flatMap(({ from, to }) =>
      from === part.name ? [columnOf.get(to)] : to === part.name ? [columnOf.get(from)] : [],
    )
    return reached.some((column, at) => reached.indexOf(column) !== at)
  }
  const busiest = Math.max(0, ...parts.filter(fans).map(({ name }) => degree(name)))
  return (part: ZonePart) => fans(part) && degree(part.name) === busiest
}

export const outerOf = (zones: readonly Zoned[], parts: readonly ZonePart[]) =>
  zones.findLast((zone) => parts.every((part) => zone.layers.includes(part.layer.trim())))

export const bannerOf = (
  banner: { readonly label: string; readonly text: string } | undefined,
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | undefined,
) =>
  banner === undefined || box === undefined
    ? []
    : [
        {
          key: banner.label,
          members: [],
          box,
          look: "field" as const,
          label: `${banner.label}: ${banner.text}`,
          ink: "text" as const,
        },
      ]

export function sharedTechnology(column: readonly ZonePart[]) {
  const values = new Set(column.map(technologyOf).filter((value) => value !== ""))
  return values.size === 1 ? [...values][0]! : ""
}

export const tileChoices = (large: number, small: number, least: number) =>
  [
    [large, true, false],
    [small, true, false],
    [large, true, true],
    [large, false, false],
    [small, true, true],
    [small, false, false],
    [large, false, true],
    [small, false, true],
    [least, true, false],
    [least, false, false],
    [least, true, true],
    [least, false, true],
  ] as const

export function posterTiers(large: number, small: number, least: number) {
  const plain = tileChoices(large, small, least)
  const formed = (form: "poster" | "compact", smallest: boolean) =>
    plain
      .filter(([side]) => (side === least) === smallest)
      .map(([side, shown, beside]) => [side, shown, beside, form] as const)
  return [formed("poster", false), formed("poster", true), formed("compact", false), formed("compact", true)]
}

export function firstFit<C, S extends { readonly total: number }>(
  tiers: readonly (readonly C[])[],
  gaps: readonly number[],
  sized: (choice: C, gap: number) => S,
  room: number,
): (S & { readonly gap: number }) | undefined {
  for (const tier of tiers)
    for (const gap of gaps) {
      const fit = tier.map((choice) => sized(choice, gap)).find(({ total }) => total <= room)
      if (fit !== undefined) return { ...fit, gap }
    }
  return undefined
}
