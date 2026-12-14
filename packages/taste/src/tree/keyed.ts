import type { Property } from "./block-props.js"

export type Aliases = Readonly<Record<string, string>>

export const aliased = (value: unknown, aliases: Aliases) =>
  typeof value === "string" && Object.hasOwn(aliases, value) ? aliases[value] : value

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export function keyed(
  names: Readonly<Record<string, readonly string[]>>,
  fallback: Readonly<Record<string, string>>,
  aliases: Readonly<Record<string, Aliases>> = {},
  type = `{ ${Object.entries(names)
    .map(([key, each]) => `${key}: ${each.join(" | ")}`)
    .join(", ")} }, each optional`,
): Property<Readonly<Record<string, string>>> {
  const takes = (key: string, value: unknown) =>
    Object.hasOwn(names, key) && typeof value === "string" && names[key]!.includes(value)
  return {
    type,
    default: fallback,
    accepts: (value): value is Readonly<Record<string, string>> =>
      isRecord(value) && Object.entries(value).every(([key, each]) => takes(key, each)),
    read: (value) =>
      isRecord(value)
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, aliased(each, aliases[key] ?? {})]))
        : value,
    fault: (value) => {
      if (!isRecord(value)) return undefined
      const keys = Object.keys(names)
      for (const [key, each] of Object.entries(value)) {
        if (!Object.hasOwn(names, key)) return { path: key, words: `has no ${key}. Its keys are ${keys.join(", ")}.` }
        if (!takes(key, each))
          return { path: key, words: `${JSON.stringify(each)} is not one of ${names[key]!.join(", ")}.` }
      }
      return undefined
    },
  }
}
