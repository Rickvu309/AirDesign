import { bytesOf, limits, type Props } from "@airdesign/doom"

type Value = Props["origin"]["props"][string]

type Property<T extends Value> = {
  readonly type: string
  readonly default: T
  readonly accepts: (value: unknown) => value is T
  readonly options?: readonly T[]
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

export function fraction(fallback: number): Property<number> {
  return {
    type: "a number from 0 to 1",
    default: fallback,
    accepts: (value): value is number => typeof value === "number" && value >= 0 && value <= 1,
  }
}

export type Item<F extends string> = { readonly [K in F]: string }

export function items<const F extends string>(
  fields: readonly F[],
  fallback: readonly Item<F>[],
  count: { readonly min: number; readonly max: number },
): Property<readonly Item<F>[]> {
  const words = text("")
  const allowed: ReadonlySet<string> = new Set(fields)
  const isItem = (item: unknown): item is Item<F> =>
    typeof item === "object" &&
    item !== null &&
    !Array.isArray(item) &&
    Object.keys(item).every((key) => allowed.has(key)) &&
    fields.every((key) => words.accepts((item as Record<string, unknown>)[key]))
  const many = count.min === count.max ? String(count.min) : `${String(count.min)} to ${String(count.max)}`
  return {
    type: `a list of ${many} items, each { ${fields.join(", ")} } in text`,
    default: fallback,
    accepts: (value): value is readonly Item<F>[] =>
      Array.isArray(value) && value.length >= count.min && value.length <= count.max && value.every(isItem),
  }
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

export const blockRules = <const T extends Readonly<Record<string, number>>>(rules: T): T => rules
