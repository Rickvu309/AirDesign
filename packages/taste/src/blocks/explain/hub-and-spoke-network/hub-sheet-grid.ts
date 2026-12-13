import type { ZoneLink, ZonePart } from "../../../families/zones/index.js"

export type Band = { readonly name: string; readonly low: number; readonly high: number }
export type Member =
  | { readonly kind: "layer"; readonly name: string }
  | { readonly kind: "zone"; readonly name: string; readonly children: readonly Member[] }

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

export const technologyOf = (part: ZonePart) =>
  part.technology.trim() === "" ? part.type.trim() : part.technology.trim()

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
