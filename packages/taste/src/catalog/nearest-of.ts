import { type Cast, type Schema } from "../tree/index.js"
import { definitionNamed } from "./block-names.js"

export function nearestOf(name: unknown, raw: unknown): { readonly props: unknown; readonly notes: readonly string[] } {
  const schema: Schema | undefined = typeof name === "string" ? definitionNamed(name)?.props : undefined
  if (schema === undefined || typeof raw !== "object" || raw === null || Array.isArray(raw))
    return { props: raw, notes: [] }
  const notes: string[] = []
  const props = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => {
      const near = schema[key]?.near?.(value, key)
      if (near === undefined) return [key, value]
      notes.push(...near.notes.map((note) => `${String(name)}: ${note}`))
      return [key, near.value]
    }),
  )
  return { props, notes }
}

export const growthOf = (name: unknown): boolean =>
  typeof name === "string" && definitionNamed(name)?.growsToMinimum === true

export function castOf(name: unknown): readonly (readonly [string, Cast])[] {
  const schema: Schema | undefined = typeof name === "string" ? definitionNamed(name)?.props : undefined
  return Object.entries(schema ?? {}).flatMap(([key, property]) =>
    property.cast === undefined ? [] : [[key, property.cast] as const],
  )
}
