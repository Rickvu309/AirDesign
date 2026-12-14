import type { Property } from "./block-props.js"
import { type Aliases, aliased } from "./keyed.js"

export function choice<const T extends string>(options: readonly T[], fallback: T, aliases: Aliases = {}): Property<T> {
  const names: ReadonlySet<string> = new Set(options)
  return {
    type: options.join(", "),
    default: fallback,
    accepts: (value): value is T => typeof value === "string" && names.has(value),
    options,
    ...(Object.keys(aliases).length === 0 ? {} : { read: (value: unknown) => aliased(value, aliases) }),
  }
}

const listMarkers = ["bullet", "number"] as const
export type ListMarker = (typeof listMarkers)[number]

export function itemOrder(fallback: ListMarker = "bullet"): Property<ListMarker> {
  return {
    ...choice(listMarkers, fallback),
    type: '"bullet" for independent items or "number" for ordered items such as sequences, ranks and steps',
  }
}
