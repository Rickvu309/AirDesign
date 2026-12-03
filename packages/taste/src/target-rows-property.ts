import { counts, type Property, text } from "./block-props.js"

export type TargetRow = readonly [name: string, actual: number | null, target: number | null]
const row = counts({ fields: 3 })

export function targetRows(fallback: readonly TargetRow[]): Property<readonly TargetRow[]> {
  const name = text("")
  const isValue = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value))
  const isRow = (value: unknown): value is TargetRow =>
    Array.isArray(value) &&
    value.length === row.fields &&
    name.accepts(value[0]) &&
    value[0].trim() !== "" &&
    isValue(value[1]) &&
    isValue(value[2])
  return {
    type: "a list of [name, actual, target] rows with different names, actual and target numbers or null when there is none",
    default: fallback,
    accepts: (value): value is readonly TargetRow[] =>
      Array.isArray(value) &&
      value.length > 0 &&
      value.every(isRow) &&
      new Set(value.map(([each]) => each)).size === value.length,
  }
}
