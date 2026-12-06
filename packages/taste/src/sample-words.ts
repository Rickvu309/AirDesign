import type { Schema } from "./block-props.js"
import { blockDefinitions } from "./blocks/index.js"

const placedKeys = ["focus", "title", "subtitle"] as const
const rebuiltKeys = ["focus"] as const

const mentions = (value: unknown, word: string): boolean =>
  value === word ||
  (Array.isArray(value) && value.some((each) => mentions(each, word))) ||
  (typeof value === "object" && value !== null && Object.values(value).some((each) => mentions(each, word)))

export function withoutSampleWords(name: unknown, raw: unknown, stored?: Readonly<Record<string, unknown>>): unknown {
  const schema: Schema | undefined = typeof name === "string" ? blockDefinitions.get(name)?.props : undefined
  if (schema === undefined || typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const given = raw as Readonly<Record<string, unknown>>
  const values = Object.values(given)
  if (!values.some(Array.isArray)) return raw
  const blank = (stored === undefined ? placedKeys : rebuiltKeys).filter((key) => {
    const property = Object.hasOwn(schema, key) ? schema[key] : undefined
    const sample = property?.default
    return (
      typeof sample === "string" &&
      sample !== "" &&
      !Object.hasOwn(given, key) &&
      (stored?.[key] ?? sample) === sample &&
      property?.accepts("") === true &&
      !values.some((value) => mentions(value, sample))
    )
  })
  return blank.length === 0 ? raw : { ...given, ...Object.fromEntries(blank.map((key) => [key, ""])) }
}
