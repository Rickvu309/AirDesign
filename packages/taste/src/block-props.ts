import { bytesOf, limits, type Props } from "@airdesign/doom"

type Value = Props["origin"]["props"][string]

type Property<T extends Value> = {
  readonly type: string
  readonly default: T
  readonly accepts: (value: unknown) => value is T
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

export function text(fallback: string): Property<string> {
  return {
    type: "text",
    default: fallback,
    accepts: (value): value is string =>
      typeof value === "string" &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|[\ud800-\udfff]/u.test(value) &&
      bytesOf(value) <= limits.valueBytes,
  }
}

export function choice<const T extends string>(options: readonly T[], fallback: T): Property<T> {
  const names: ReadonlySet<string> = new Set(options)
  return {
    type: options.join(", "),
    default: fallback,
    accepts: (value): value is T => typeof value === "string" && names.has(value),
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
