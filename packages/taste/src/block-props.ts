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
