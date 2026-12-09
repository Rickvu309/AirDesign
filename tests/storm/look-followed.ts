import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"

export const fieldOf = (value: unknown, field: string): unknown =>
  field
    .split(".")
    .reduce<unknown>(
      (at, key) => (typeof at === "object" && at !== null ? (at as Record<string, unknown>)[key] : undefined),
      value,
    )

const setAt = (value: unknown, path: readonly string[], next: unknown): unknown => {
  const [key, ...rest] = path
  if (key === undefined) return next
  if (Array.isArray(value)) return value.map((each, at) => (String(at) === key ? setAt(each, rest, next) : each))
  return { ...(value as Record<string, unknown>), [key]: setAt((value as Record<string, unknown>)[key], rest, next) }
}

export function followingLook(after: doom.Doom, node: doom.NodeId, prop: string, expected: unknown): unknown {
  const layer = after.nodes.get(node)
  const bound = doom.propOf(layer, "bound") ?? {}
  const { theme, size, values } = doom.deckOf(after)
  const variables = variablesOf(theme, size, values)
  let next = expected
  for (const [field, name] of Object.entries(bound)) {
    if (field.split(".")[0] !== prop || fieldOf({ [prop]: next }, field) === undefined) continue
    const shown = fieldOf(layer, field)
    if (doom.sameValue(shown, doom.boundValue(variables, name, field)))
      next = setAt(next, field.split(".").slice(1), shown)
  }
  return next
}
