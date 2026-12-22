import { pastMost, counts, type Property } from "../../../tree/index.js"
import { type Context, type Relationship, insurerRelationships } from "./sample.js"
import { distinct, isRecord, isWords, refuser } from "../../../families/services/index.js"

export const most = counts({ contexts: 6, relationships: 7, columns: 3, rows: 2, placed: 8 })
export const refuse: (field: string, note: string) => never = refuser("context-map")
const split = "Split the map around one integration question."
export const plainLinks = "plain related-to links: use system-landscape or dependency-map"

export const relations = {
  "customer-supplier": { words: "Customer-Supplier", symmetric: false },
  "upstream-downstream": { words: "Upstream-Downstream", symmetric: false },
  partnership: { words: "Partnership", symmetric: true },
  "shared-kernel": { words: "Shared Kernel", symmetric: true },
} as const
type Relation = keyof typeof relations

export const roles = {
  "open-host-service": { code: "OHS", side: "upstream", words: "Open host service (OHS)" },
  "published-language": { code: "PL", side: "upstream", words: "Published language (PL)" },
  "anticorruption-layer": {
    code: "ACL",
    side: "downstream",
    words: "Anticorruption layer (ACL)",
  },
  conformist: { code: "CF", side: "downstream", words: "Conformist (CF)" },
} as const
export type Role = keyof typeof roles

const relationCodes: Readonly<Record<string, Relation>> = {
  cs: "customer-supplier",
  ud: "upstream-downstream",
  p: "partnership",
  sk: "shared-kernel",
}

const said = (word: string) =>
  word
    .trim()
    .toLowerCase()
    .replace(/anti[\s_-]+corruption/g, "anticorruption")
    .replace(/[\s_/]+/g, "-")

function relationOf(word: string): Relation | undefined {
  const key = said(word)
  return Object.hasOwn(relations, key) ? (key as Relation) : relationCodes[key.replace(/-/g, "")]
}

function roleOf(word: string): Role | undefined {
  const key = said(word)
  if (Object.hasOwn(roles, key)) return key as Role
  return (Object.keys(roles) as Role[]).find((role) => roles[role].code.toLowerCase() === key)
}

const relationList = Object.values(relations)
  .map(({ words }) => words.toLowerCase().replace(/ /g, "-"))
  .join(", ")
const roleList = (side: "upstream" | "downstream") =>
  (Object.keys(roles) as Role[])
    .filter((role) => roles[role].side === side)
    .map((role) => `${role} (${roles[role].code})`)
    .join(" or ")

const fields = ["pattern", "upstream", "downstream", "between", "upstreamPatterns", "downstreamPattern"]

const isRelationship = (value: unknown): value is Relationship =>
  isRecord(value) &&
  isWords(value.pattern) &&
  Object.keys(value).every((field) => fields.includes(field)) &&
  ["upstream", "downstream", "downstreamPattern"].every(
    (field) => value[field] === undefined || isWords(value[field]),
  ) &&
  [value.between, value.upstreamPatterns].every(
    (list) => list === undefined || (Array.isArray(list) && list.every(isWords)),
  )

export const relationships: Property<readonly Relationship[]> = {
  type: `up to ${String(most.relationships)} relationships, each { upstream, downstream, pattern: customer-supplier or upstream-downstream, upstreamPatterns?: [open-host-service, published-language], downstreamPattern?: anticorruption-layer or conformist } or { between: [a, b], pattern: partnership or shared-kernel }`,
  default: insurerRelationships,
  accepts: (value): value is readonly Relationship[] => Array.isArray(value) && value.every(isRelationship),
}

export function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (["links", "edges", "connections", "dependencies"].some((field) => Object.hasOwn(raw, field)))
    refuse("relationships", plainLinks)
  if (Object.hasOwn(raw, "contexts") && !Object.hasOwn(raw, "relationships"))
    refuse("relationships", `give each relationship its DDD pattern; for ${plainLinks}`)
  if (!Array.isArray(raw.relationships)) return
  for (const item of raw.relationships) {
    if (!isRecord(item) || !isWords(item.pattern) || item.pattern.trim() === "")
      refuse("relationships", `give every relationship a DDD pattern (${relationList}); for ${plainLinks}`)
  }
}

export type Link = {
  readonly relation: Relation
  readonly ends: readonly [string, string]
  readonly symmetric: boolean
  readonly up: readonly Role[]
  readonly down: readonly Role[]
}

function linkOf(item: Relationship, names: ReadonlySet<string>): Link {
  const relation =
    relationOf(item.pattern) ??
    refuse("relationships", `${item.pattern.trim()} is not a DDD relationship pattern; use one of ${relationList}`)
  const { symmetric } = relations[relation]
  const known = (word: string) =>
    [
      word,
      roleOf(word) ??
        refuse(
          "relationships",
          `${word.trim()} is not a DDD role; upstream roles are ${roleList("upstream")}, downstream roles are ${roleList("downstream")}`,
        ),
    ] as const
  const upList = (item.upstreamPatterns ?? []).map(known)
  const downList = item.downstreamPattern === undefined ? [] : [known(item.downstreamPattern)]
  for (const [word, role] of upList)
    if (roles[role].side !== "upstream")
      refuse("relationships", `${word.trim()} belongs to the downstream side: give it as downstreamPattern`)
  for (const [word, role] of downList)
    if (roles[role].side !== "downstream")
      refuse("relationships", `${word.trim()} belongs to the upstream side: give it in upstreamPatterns`)
  let ends: readonly string[]
  if (symmetric) {
    if (item.upstream !== undefined || item.downstream !== undefined || upList.length + downList.length > 0)
      refuse(
        "relationships",
        `${relations[relation].words} is symmetric: give it as { between: [a, b], pattern } with no upstream, downstream or role`,
      )
    ends = (item.between ?? []).map((name) => name.trim())
    if (ends.length !== 2)
      refuse("relationships", `give ${relations[relation].words} the two contexts it joins in between`)
  } else {
    if (item.between !== undefined || item.upstream === undefined || item.downstream === undefined)
      refuse(
        "relationships",
        `${relations[relation].words} is asymmetric: name its upstream and its downstream context, not between`,
      )
    ends = [item.upstream.trim(), item.downstream.trim()]
  }
  const [a, b] = ends as [string, string]
  for (const name of ends) if (!names.has(name)) refuse("relationships", `${name} is not one of the contexts`)
  if (a === b) refuse("relationships", `${a} cannot relate to itself`)
  return {
    relation,
    ends: [a, b],
    symmetric,
    up: upList.map(([, role]) => role),
    down: downList.map(([, role]) => role),
  }
}

export type Grid = {
  readonly columns: number
  readonly rows: number
  readonly cell: ReadonlyMap<string, { readonly column: number; readonly row: number }>
}

const columnsFor = (count: number) => Math.max(most.columns, Math.ceil(count / most.rows))

function shapesFor(count: number): readonly (readonly [number, number])[] {
  const all: (readonly [number, number])[] = []
  for (let rows = 1; rows <= most.rows; rows += 1)
    for (let columns = 1; columns <= columnsFor(count); columns += 1)
      if (columns * rows >= count) all.push([columns, rows])
  return all.sort((a, b) => a[1] - b[1] || a[0] - b[0])
}

function gridOf(names: readonly string[], links: readonly Link[]): Grid | undefined {
  for (const [columns, rows] of shapesFor(names.length)) {
    const at: number[] = []
    const used = new Set<number>()
    const near = (a: number, b: number) => {
      const [ac, ar, bc, br] = [a % columns, Math.floor(a / columns), b % columns, Math.floor(b / columns)]
      return Math.abs(ac - bc) + Math.abs(ar - br) === 1
    }
    const fits = (index: number) =>
      links.every(({ ends }) => {
        const [a, b] = ends.map((name) => names.indexOf(name)) as [number, number]
        return a > index || b > index || near(at[a]!, at[b]!)
      })
    const place = (index: number): boolean => {
      if (index === names.length) return true
      for (let spot = 0; spot < columns * rows; spot += 1) {
        if (used.has(spot)) continue
        at[index] = spot
        used.add(spot)
        if (fits(index) && place(index + 1)) return true
        used.delete(spot)
      }
      return false
    }
    if (place(0))
      return {
        columns,
        rows,
        cell: new Map(
          names.map((name, index) => [name, { column: at[index]! % columns, row: Math.floor(at[index]! / columns) }]),
        ),
      }
  }
  return undefined
}

export type ContextMap = { readonly contexts: readonly Context[]; readonly links: readonly Link[]; readonly grid: Grid }

export function mapOf(contexts: readonly Context[], list: readonly Relationship[]): ContextMap {
  if (contexts.length < 2) refuse("contexts", "draw at least two bounded contexts")
  if (contexts.length > most.placed)
    refuse(
      "contexts",
      `a map places up to ${String(most.placed)} contexts: split the map around one integration question`,
    )
  pastMost("contexts", contexts.length, most.contexts, { things: "contexts", reads: "a slide", fix: split })
  pastMost("relationships", list.length, most.relationships, { things: "relationships", reads: "a slide", fix: split })
  if (list.length === 0) refuse("relationships", `give at least one typed relationship; for ${plainLinks}`)
  const names = contexts.map(({ name }) => name.trim())
  distinct(names, "context", (note) => refuse("contexts", note))
  for (const { name, does } of contexts)
    if (does.trim() === "") refuse("contexts", `give ${name.trim()} its responsibility in does`)
  const links = list.map((item) => linkOf(item, new Set(names)))
  const pairs = new Set<string>()
  for (const { ends } of links) {
    const pair = [...ends].sort().join(" and ")
    if (pairs.has(pair)) refuse("relationships", `${pair} relate once: give one pattern for the pair`)
    pairs.add(pair)
  }
  const grid = gridOf(names, links)
  if (grid === undefined)
    refuse(
      "relationships",
      `a slide draws each relationship between side-by-side contexts in ${String(most.rows)} rows of ${String(columnsFor(names.length))}, at most 3 per context; split the map around one integration question and repeat shared context names`,
    )
  return { contexts, links, grid }
}
