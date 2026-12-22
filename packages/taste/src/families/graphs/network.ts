import { advise, BlockPropertyError, filled, keysOf, quote } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { LayoutFrame } from "../../tree/index.js"

export const rankNames = ["1", "2", "3", "4"] as const
export const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export function networkRules(block: string, advice: string) {
  const refuse = (field: string, reason: string): never => {
    throw new BlockPropertyError(field, `${block}: ${field}: ${reason}. ${advice}`)
  }

  const named = <T extends { readonly name: string }>(field: string, items: readonly T[]) => {
    const names = items.map(({ name }) => name.trim())
    if (names.some((name) => !filled("").accepts(name))) refuse(field, "give each item a name on one line")
    if (new Set(names).size !== names.length) refuse(field, "give each item a different name")
    const keys = keysOf(names, (at) => `Item ${String(at + 1)}`, ["Focus question", "Dependency focus", "Arrow key"])
    return new Map(items.map((item, at) => [names[at]!, { ...item, name: names[at]!, key: keys[at]! }]))
  }

  const joined = <T extends { readonly from: string; readonly to: string }>(
    links: readonly T[],
    nodes: ReadonlyMap<string, { readonly key: string }>,
  ) => {
    const seen = new Set<string>()
    return links.map((link) => {
      const from = link.from.trim()
      const to = link.to.trim()
      const start = nodes.get(from) ?? refuse("links", `name a listed source for ${quote(link.from)}`)
      const end = nodes.get(to) ?? refuse("links", `name a listed target or prerequisite for ${quote(link.to)}`)
      if (start === end) refuse("links", `${quote(from)} must link to a different item`)
      const pair = JSON.stringify([from, to])
      if (seen.has(pair)) refuse("links", `${quote(from)} to ${quote(to)} is listed twice`)
      seen.add(pair)
      return { ...link, from, to, name: `${start.key} → ${end.key}`, start: start.key, end: end.key }
    })
  }

  const ranked = <T extends { readonly rank: string }>(
    field: string,
    items: ReadonlyMap<string, T>,
    across: number,
  ) => {
    const listed = [...new Set([...items.values()].map(({ rank }) => rank))].sort()
    if (listed.some((rank, at) => rank !== rankNames[at]))
      refuse(field, "number occupied ranks consecutively from 1 to 4")
    const rows = listed.map((rank) => [...items.values()].filter((item) => item.rank === rank))
    const widest = Math.max(...rows.map((row) => row.length))
    if (widest > across)
      advise(
        field,
        "block-count",
        `${String(widest)} items in one rank are more than the ${String(across)} a rank reads well with. ${advice}`,
      )
    return rows
  }

  return { refuse, named, joined, ranked }
}

export function gridTrack(
  name: string,
  cell: { readonly row: number; readonly col: number },
  size: { readonly w: 0 | `{${string}}`; readonly h: 0 | `{${string}}` },
): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      cell,
      box: { x: 0, y: 0, ...size, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
    },
    children: [],
  }
}

export function routeOf(
  path: readonly string[],
  known: (name: string) => boolean,
  refuse: (field: string, reason: string) => never,
  what: string,
  fallback: () => readonly string[],
): readonly string[] {
  const route = path.map((name) => name.trim())
  if (route.length === 0) return []
  if (!route.some(known)) return fallback()
  const missing = route.find((name) => !known(name))
  if (missing !== undefined) refuse("path", `name a listed ${what} for ${quote(missing)}, or leave path empty`)
  return route
}

type Reference = `{${string}}`
type Growth = { readonly level: Reference; readonly step: Reference }

const steps = {
  caption: "body2",
  body2: "regular",
  small: "subheading",
  subheading: "heading-compact",
} as const

type Stepped = keyof typeof steps

function grownKit(kit: Kit, scale: number, grown: ReadonlySet<string>, step: Reference): Kit {
  return {
    ...kit,
    number: (reference) =>
      reference === step ? 1 : grown.has(reference) ? Math.round(kit.number(reference) * scale) : kit.number(reference),
  }
}

export function graphFills(kit: Kit, grown: readonly Reference[], { level, step }: Growth): readonly Kit[] {
  return [grownKit(kit, kit.number(level), new Set<string>(grown), step)]
}

export function typeStep<S extends string>(kit: Kit, step: Reference, style: S): S | (typeof steps)[Stepped] {
  return kit.number(step) > 0 && style in steps ? steps[style as Stepped] : style
}
