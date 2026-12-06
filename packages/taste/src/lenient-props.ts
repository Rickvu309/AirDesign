import { blockDefinitions } from "./blocks/index.js"

function shaped(given: unknown, sample: unknown): unknown {
  if (
    typeof sample === "string" &&
    sample.includes("\n") &&
    Array.isArray(given) &&
    given.every((each) => typeof each === "string")
  )
    return given.join("\n")
  if (Array.isArray(sample) && Array.isArray(given) && sample.length > 0)
    return given.map((each) => shaped(each, sample[0]))
  if (
    typeof sample === "object" &&
    sample !== null &&
    !Array.isArray(sample) &&
    typeof given === "object" &&
    given !== null &&
    !Array.isArray(given)
  )
    return Object.fromEntries(
      Object.entries(given).map(([key, value]) => [key, shaped(value, (sample as Record<string, unknown>)[key])]),
    )
  return given
}

export function blockPropsOf(name: unknown, raw: unknown): unknown {
  const definition = typeof name === "string" ? blockDefinitions.get(name) : undefined
  if (definition === undefined || typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const props: Readonly<Record<string, { readonly default: unknown } | undefined>> = definition.props
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, shaped(value, props[key]?.default)]))
}
