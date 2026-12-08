import { bytesOf, limits } from "@airdesign/doom"

import { filled, gridMost, type Property, text } from "./block-props.js"

export type Measure = {
  readonly name: string
  readonly values: readonly (number | null)[]
  readonly unit?: string
  readonly target?: number | null
  readonly better?: "up" | "down"
  readonly group?: string
}

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)

export function measures(fallback: readonly Measure[], grouped: boolean): Property<readonly Measure[]> {
  const words = text("")
  const named = filled("")
  const keys: ReadonlySet<string> = new Set([
    "name",
    "values",
    "unit",
    "target",
    "better",
    ...(grouped ? ["group"] : []),
  ])
  const isMeasure = (value: unknown): value is Measure => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { name, values, unit, target, better, group } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      named.accepts(name) &&
      Array.isArray(values) &&
      values.every((each) => each === null || finite(each)) &&
      (unit === undefined || words.accepts(unit)) &&
      (target === undefined || target === null || finite(target)) &&
      (better === undefined || better === "up" || better === "down") &&
      (group === undefined || named.accepts(group))
    )
  }
  const fields = grouped ? "name, values, unit?, target?, better?, group?" : "name, values, unit?, target?, better?"
  return {
    type: `a list of measures { ${fields} }: values one number per period, oldest first, null when there is no data; unit the text after each value, such as % or " days"; target the level to meet, or null; better "down" when a lower value is better${grouped ? "; group the heading the measure sits under, the same for neighbouring measures" : ""}`,
    default: fallback,
    accepts: (value): value is readonly Measure[] =>
      Array.isArray(value) &&
      value.length <= gridMost.rows &&
      value.every(isMeasure) &&
      new Set(value.map(({ name }: Measure) => name)).size === value.length &&
      bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}
