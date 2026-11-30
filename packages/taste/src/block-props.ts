import { bytesOf, limits, type Props } from "@airdesign/doom"

type Value = Props["origin"]["props"][string]

export type Swap = (name: string, field: string) => unknown

type Property<T extends Value> = {
  readonly type: string
  readonly default: T
  readonly accepts: (value: unknown) => value is T
  readonly options?: readonly T[]
  readonly pictures?: (value: unknown, field: string, swap: Swap) => unknown
}

export type Schema = Readonly<Record<string, Property<Value>>>
export type Values<S extends Schema> = { readonly [K in keyof S]: S[K]["default"] }

export class BlockPropertyError extends Error {
  readonly field: string

  constructor(field: string, note: string) {
    super(note)
    this.field = field
  }
}

export function text(fallback: string, meaning = "text"): Property<string> {
  return {
    type: meaning,
    default: fallback,
    accepts: (value): value is string =>
      typeof value === "string" &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|[\ud800-\udfff]/u.test(value) &&
      bytesOf(value) <= limits.valueBytes,
  }
}

export function filled(fallback: string, meaning = "one line of text that is not empty"): Property<string> {
  const words = text(fallback)
  return {
    type: meaning,
    default: fallback,
    accepts: (value): value is string => words.accepts(value) && value.trim() !== "" && !value.includes("\n"),
  }
}

export function magnitude(fallback: string): Property<string> {
  const line = filled(fallback)
  return {
    type: "the size of a change on one line with no sign or arrow, such as 12% or 3 pts",
    default: fallback,
    accepts: (value): value is string => line.accepts(value) && !/^[\s+\-\u2212\u00b1\u25b2\u25bc\u25b6]/u.test(value),
  }
}

export function icon(fallback: string): Property<string> {
  return {
    type: "a Lucide icon name, such as users or trending-up",
    default: fallback,
    accepts: (value): value is string => typeof value === "string" && /^([a-z0-9-]+\/)?[a-z0-9-]{1,60}$/.test(value),
  }
}

export function picture(): Property<string> {
  return {
    type: "an https address of a PNG, JPEG or GIF, or the asset hash of a picture in this deck, or empty for none",
    default: "",
    accepts: (value): value is string => typeof value === "string" && /^([0-9a-f]{64})?$/.test(value),
    pictures: (value, field, swap) => (typeof value === "string" && value !== "" ? swap(value, field) : value),
  }
}

export function aspect(fallback: number): Property<number> {
  return {
    type: "a picture's width over its height, from 0.1 to 20",
    default: fallback,
    accepts: (value): value is number => typeof value === "number" && value >= 0.1 && value <= 20,
  }
}

export function whole(fallback: number, most: number): Property<number> {
  return {
    type: `a whole number from 1 to ${String(most)}`,
    default: fallback,
    accepts: (value): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= most,
  }
}

export function level(fallback: number, most: number): Property<number> {
  return {
    type: `a whole number from 0 to ${String(most)}`,
    default: fallback,
    accepts: (value): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most,
    options: Array.from({ length: most + 1 }, (_, at) => at),
  }
}

export const share: Property<number> = {
  type: "a number from 0.01 to 1000",
  default: 1,
  accepts: (value): value is number =>
    typeof value === "number" && Number.isFinite(value) && value >= 0.01 && value <= 1_000,
}

export const gridMost = { rows: 64, columns: 24 } as const

export function list<const T extends Value>(
  item: Property<T>,
  fallback: readonly T[],
  most: number,
  type = `a list of up to ${String(most)} items, each ${item.type}`,
): Property<readonly T[]> {
  return {
    type,
    default: fallback,
    accepts: (value): value is readonly T[] =>
      Array.isArray(value) &&
      value.length <= most &&
      value.every((each) => item.accepts(each)) &&
      bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}

export function choice<const T extends string>(options: readonly T[], fallback: T): Property<T> {
  const names: ReadonlySet<string> = new Set(options)
  return {
    type: options.join(", "),
    default: fallback,
    accepts: (value): value is T => typeof value === "string" && names.has(value),
    options,
  }
}

export type Row = readonly [name: string, value: number | null]

export function rows(fallback: readonly Row[]): Property<readonly Row[]> {
  const name = text("")
  const isRow = (value: unknown): value is Row =>
    Array.isArray(value) &&
    value.length === 2 &&
    name.accepts(value[0]) &&
    value[0].trim() !== "" &&
    (value[1] === null || (typeof value[1] === "number" && Number.isFinite(value[1])))
  return {
    type: "a list of [name, value] rows with different names, value a number or null when there is no data",
    default: fallback,
    accepts: (value): value is readonly Row[] =>
      Array.isArray(value) &&
      value.length > 0 &&
      value.every(isRow) &&
      new Set(value.map(([each]) => each)).size === value.length,
  }
}

const isFilled = (value: unknown): value is string => text("").accepts(value) && value.trim() !== ""
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const between = (list: readonly unknown[], { min, max }: Count) => list.length >= min && list.length <= max
const distinct = (list: readonly string[]) => new Set(list).size === list.length
const counted = ({ min, max }: Count) => (min === max ? String(min) : `${String(min)} to ${String(max)}`)

type Count = { readonly min: number; readonly max: number }

export function row(fallback: readonly [name: string, value: number]): Property<readonly [string, number]> {
  return {
    type: "a [name, value] pair, value a number",
    default: fallback,
    accepts: (value): value is readonly [string, number] =>
      Array.isArray(value) && value.length === 2 && isFilled(value[0]) && finite(value[1]),
  }
}

export function names(
  fallback: readonly string[],
  count: Count,
  meaning = "different names",
): Property<readonly string[]> {
  return {
    type: `a list of ${counted(count)} ${meaning}`,
    default: fallback,
    accepts: (value): value is readonly string[] =>
      Array.isArray(value) && between(value, count) && value.every(isFilled) && distinct(value),
  }
}

export type Goal = {
  readonly goal: string
  readonly period: string
  readonly value: number | null
  readonly target: number
}

export function goals(fallback: readonly Goal[], count: Count): Property<readonly Goal[]> {
  const words = text("")
  const fields: ReadonlySet<string> = new Set(["goal", "period", "value", "target"])
  const isGoal = (each: unknown): each is Goal => {
    if (typeof each !== "object" || each === null || Array.isArray(each)) return false
    const { goal, period, value, target } = each as Record<string, unknown>
    return (
      Object.keys(each).every((key) => fields.has(key)) &&
      isFilled(goal) &&
      words.accepts(period) &&
      finite(target) &&
      (value === null || finite(value))
    )
  }
  return {
    type: `a list of ${counted(count)} goals, each { goal, period, value, target }: goal and period in text, target a number above zero, value a number or null when there is no figure yet`,
    default: fallback,
    accepts: (value): value is readonly Goal[] =>
      Array.isArray(value) &&
      between(value, count) &&
      value.every(isGoal) &&
      distinct(value.map((each: Goal) => each.goal)),
  }
}

export type Series = readonly [name: string, values: readonly (number | null)[]]

export function series(
  fallback: readonly Series[],
  count: Count,
  meaning = `a list of ${counted(count)} [name, values] series with different names, one value per period, null when there is no data`,
): Property<readonly Series[]> {
  const isSeries = (value: unknown): value is Series =>
    Array.isArray(value) &&
    value.length === 2 &&
    isFilled(value[0]) &&
    Array.isArray(value[1]) &&
    value[1].every((each) => each === null || finite(each))
  return {
    type: meaning,
    default: fallback,
    accepts: (value): value is readonly Series[] =>
      Array.isArray(value) && between(value, count) && value.every(isSeries) && distinct(value.map(([name]) => name)),
  }
}

export type Point = readonly [x: number, y: number]

export function points(): Property<readonly (Point | null)[]> {
  const isPoint = (value: unknown): value is Point => Array.isArray(value) && value.length === 2 && value.every(finite)
  return {
    type: "a list of [x, y] points, each from 0 to 1 across and down the part's box, null for a gap",
    default: [],
    accepts: (value): value is readonly (Point | null)[] =>
      Array.isArray(value) && value.every((each) => each === null || isPoint(each)),
  }
}

export type AreaPoint = readonly [x: number, top: number, bottom: number]

export function areaPoints(): Property<readonly (AreaPoint | null)[]> {
  const isPoint = (value: unknown): value is AreaPoint =>
    Array.isArray(value) && value.length === 3 && value.every(finite)
  return {
    type: "a list of [x, top, bottom] points, each from 0 to 1 across and down the part's box, null for a gap",
    default: [],
    accepts: (value): value is readonly (AreaPoint | null)[] =>
      Array.isArray(value) && value.every((each) => each === null || isPoint(each)),
  }
}

export type Spot = { readonly text: string; readonly x: number; readonly y: number }

export function spots(fallback: readonly Spot[], most: number, beyond: string): Property<readonly Spot[]> {
  const words = filled("")
  const share = fraction(0)
  const isSpot = (value: unknown): value is Spot => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { text: said, x, y, ...rest } = value as Record<string, unknown>
    return Object.keys(rest).length === 0 && words.accepts(said) && share.accepts(x) && share.accepts(y)
  }
  return {
    type: `a list of up to ${String(most)} { text, x, y }, text a few words on one line, x and y from 0 to 1 across and down to the spot it names; ${beyond}`,
    default: fallback,
    accepts: (value): value is readonly Spot[] => Array.isArray(value) && value.length <= most && value.every(isSpot),
  }
}

export const emphases = ["default", "emphasised", "muted"] as const
export type Emphasis = (typeof emphases)[number]
export const emphasis = choice(emphases, "default")

export function readProps<S extends Schema>(name: string, schema: S, props: unknown): Values<S> {
  if (typeof props !== "object" || props === null || Array.isArray(props))
    throw new BlockPropertyError("props", `${name}: props must be an object`)
  for (const key of Object.keys(props))
    if (!Object.hasOwn(schema, key)) throw new BlockPropertyError(key, `${name}: unknown property ${key}`)
  const given = props as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(schema).map(([key, property]) => {
      const value = Object.hasOwn(given, key) ? given[key] : property.default
      if (!property.accepts(value)) throw new BlockPropertyError(key, `${name}: ${key} must be ${property.type}`)
      return [key, value]
    }),
  ) as Values<S>
}

export function reference(fallback: number | null, meaning = "a number, or null for none"): Property<number | null> {
  return {
    type: meaning,
    default: fallback,
    accepts: (value): value is number | null => value === null || finite(value),
  }
}

export function portion(fallback: number, meaning: string): Property<number> {
  return {
    type: `${meaning}, above 0 and at most 1`,
    default: fallback,
    accepts: (value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 1,
  }
}

export function fraction(fallback: number): Property<number> {
  return {
    type: "a number from 0 to 1",
    default: fallback,
    accepts: (value): value is number => typeof value === "number" && value >= 0 && value <= 1,
  }
}

export type Item<F extends string, O extends string = never> = { readonly [K in F]: string } & {
  readonly [K in O]?: string
}

export function items<const F extends string, const O extends string = never>(
  fields: readonly F[],
  fallback: readonly Item<F, O>[],
  count: Count,
  optional: readonly O[] = [],
  advice = "",
): Property<readonly Item<F, O>[]> {
  const words = text("")
  const allowed: ReadonlySet<string> = new Set([...fields, ...optional])
  const isItem = (item: unknown): item is Item<F, O> =>
    typeof item === "object" &&
    item !== null &&
    !Array.isArray(item) &&
    Object.keys(item).every((key) => allowed.has(key)) &&
    fields.every((key) => words.accepts((item as Record<string, unknown>)[key])) &&
    optional.every((key) => !Object.hasOwn(item, key) || words.accepts((item as Record<string, unknown>)[key]))
  const named = [...fields, ...optional.map((key) => `${key}?`)]
  return {
    type: `a list of ${counted(count)} items, each { ${named.join(", ")} } in text${advice === "" ? "" : `. ${advice}`}`,
    default: fallback,
    accepts: (value): value is readonly Item<F, O>[] =>
      Array.isArray(value) && value.length >= count.min && value.length <= count.max && value.every(isItem),
  }
}

export type Entry = Readonly<Record<string, string>>

export function records(
  schema: Readonly<Record<string, Property<string>>>,
  fallback: readonly Entry[],
  count: Count,
): Property<readonly Entry[]> {
  const fields = Object.entries(schema)
  const isRecord = (item: unknown): item is Entry =>
    typeof item === "object" &&
    item !== null &&
    !Array.isArray(item) &&
    Object.keys(item).every((key) => Object.hasOwn(schema, key)) &&
    fields.every(
      ([key, property]) => !Object.hasOwn(item, key) || property.accepts((item as Record<string, unknown>)[key]),
    )
  return {
    type: `a list of ${counted(count)} items, each { ${fields.map(([key, { type }]) => `${key}?: ${type}`).join("; ")} }`,
    default: fallback,
    accepts: (value): value is readonly Entry[] =>
      Array.isArray(value) &&
      between(value, count) &&
      value.every(isRecord) &&
      bytesOf(JSON.stringify(value)) <= limits.valueBytes,
    pictures: (value, field, swap) =>
      Array.isArray(value)
        ? value.map((item: unknown, at) =>
            typeof item === "object" && item !== null && !Array.isArray(item)
              ? Object.fromEntries(
                  Object.entries(item).map(([key, each]) => [
                    key,
                    schema[key]?.pictures?.(each, `${field}.${String(at)}.${key}`, swap) ?? each,
                  ]),
                )
              : item,
          )
        : value,
  }
}

const keyLength = 60

export function keysOf(
  labels: readonly string[],
  fallback: (at: number) => string = (at) => String(at + 1),
  taken: readonly string[] = [],
): readonly string[] {
  const used = new Set(taken)
  return labels.map((label, at) => {
    const said = [...label.replace(/\s+/gu, " ").trim()].slice(0, keyLength).join("").trim()
    const base = said === "" || taken.includes(said) ? fallback(at) : said
    let key = base
    for (let count = 2; used.has(key); count += 1) key = `${base} ${String(count)}`
    used.add(key)
    return key
  })
}

export function focusIn(block: string, focus: string, names: readonly string[]): string {
  if (focus === "" || names.includes(focus)) return focus
  const listed = names.map((name) => JSON.stringify(name)).join(", ")
  throw new BlockPropertyError("focus", `${block}: focus must be "" or one of ${listed}`)
}

export const findings = ["proven", "disproven", "open"] as const
export type Finding = (typeof findings)[number]
export type Branch = {
  readonly text: string
  readonly status?: Finding
  readonly children?: readonly Branch[]
}

export function branches(fallback: readonly Branch[], deepest: number): Property<readonly Branch[]> {
  const words = text("")
  const keys: ReadonlySet<string> = new Set(["text", "status", "children"])
  const isBranch = (value: unknown, depth: number): value is Branch => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { text: said, status, children } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      words.accepts(said) &&
      said.trim() !== "" &&
      (status === undefined || findings.some((each) => each === status)) &&
      (children === undefined || isList(children, depth + 1))
    )
  }
  const isList = (value: unknown, depth: number): value is readonly Branch[] =>
    Array.isArray(value) && depth <= deepest && value.every((each) => isBranch(each, depth))
  return {
    type: `a list of { text, status?, children? }, status ${findings.join(", ")}, at most ${String(deepest)} levels deep`,
    default: fallback,
    accepts: (value): value is readonly Branch[] =>
      isList(value, 1) && bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}

export type Stage = { readonly name: string; readonly count?: number | null; readonly reason?: string }

export function stages(fallback: readonly Stage[], count: Count): Property<readonly Stage[]> {
  const keys: ReadonlySet<string> = new Set(["name", "count", "reason"])
  const isStage = (value: unknown): value is Stage => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { name, count: left, reason } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      isFilled(name) &&
      (left === undefined || left === null || (finite(left) && left >= 0)) &&
      (reason === undefined || text("").accepts(reason))
    )
  }
  return {
    type: `a list of ${counted(count)} stages { name, count?, reason? }, widest first: count is what is left at that stage, a number or null when it was not measured; reason says why the stage lost items`,
    default: fallback,
    accepts: (value): value is readonly Stage[] =>
      Array.isArray(value) &&
      value.length <= gridMost.rows &&
      value.every(isStage) &&
      bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}

export type Post = {
  readonly role: string
  readonly person?: string
  readonly vacant?: boolean
  readonly staff?: boolean
  readonly reports?: readonly Post[]
}

export function posts(fallback: readonly Post[]): Property<readonly Post[]> {
  const words = text("")
  const keys: ReadonlySet<string> = new Set(["role", "person", "vacant", "staff", "reports"])
  const yesOrNo = (value: unknown) => value === undefined || typeof value === "boolean"
  const isPost = (value: unknown): value is Post => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { role, person, vacant, staff, reports } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      isFilled(role) &&
      !role.includes("\n") &&
      (person === undefined || (words.accepts(person) && !person.includes("\n"))) &&
      yesOrNo(vacant) &&
      yesOrNo(staff) &&
      (reports === undefined || isList(reports))
    )
  }
  const isList = (value: unknown): value is readonly Post[] => Array.isArray(value) && value.every(isPost)
  return {
    type: "a list holding one post, the head; each post is { role, person?, vacant?, staff?, reports? }: role names the role or unit, person the person in it, vacant true for an empty post, staff true for an adviser drawn beside its manager, reports the posts under it",
    default: fallback,
    accepts: (value): value is readonly Post[] =>
      isList(value) && value.length > 0 && bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}

export const blockRules = <const T extends Readonly<Record<string, number>>>(rules: T): T => rules
