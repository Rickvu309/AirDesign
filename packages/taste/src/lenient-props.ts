import { blockDefinitions } from "./blocks/index.js"

type Prop = { readonly default: unknown; readonly accepts: (value: unknown) => boolean }

function filled(item: unknown, sample: readonly unknown[]): unknown {
  if (typeof item !== "object" || item === null || Array.isArray(item)) return item
  const items = sample.filter((each): each is Record<string, unknown> => typeof each === "object" && each !== null)
  if (items.length !== sample.length) return item
  const always = Object.keys(items[0] ?? {}).filter((key) => items.every((each) => typeof each[key] === "string"))
  const missing = always.filter((key) => !(key in item))
  return missing.length === 0 ? item : { ...Object.fromEntries(missing.map((key) => [key, ""])), ...item }
}

function shaped(given: unknown, sample: unknown, fill: boolean): unknown {
  if (
    typeof sample === "string" &&
    sample.includes("\n") &&
    Array.isArray(given) &&
    given.every((each) => typeof each === "string")
  )
    return given.join("\n")
  if (Array.isArray(sample) && Array.isArray(given) && sample.length > 0)
    return given.map((each) => {
      const item = shaped(each, sample[0], fill)
      return fill ? filled(item, sample) : item
    })
  if (
    typeof sample === "object" &&
    sample !== null &&
    !Array.isArray(sample) &&
    typeof given === "object" &&
    given !== null &&
    !Array.isArray(given)
  )
    return Object.fromEntries(
      Object.entries(given).map(([key, value]) => [key, shaped(value, (sample as Record<string, unknown>)[key], fill)]),
    )
  return given
}

function propOf(prop: Prop | undefined, value: unknown): unknown {
  const plain = shaped(value, prop?.default, false)
  if (prop === undefined || prop.accepts(plain)) return plain
  return shaped(value, prop.default, true)
}

export function blockPropsOf(name: unknown, raw: unknown): unknown {
  const definition = typeof name === "string" ? blockDefinitions.get(name) : undefined
  if (definition === undefined || typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const props: Readonly<Record<string, Prop | undefined>> = definition.props
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, propOf(props[key], value)]))
}
