export const stringsIn = (value: unknown): readonly string[] =>
  typeof value === "string"
    ? [value]
    : typeof value === "object" && value !== null
      ? Object.values(value).flatMap(stringsIn)
      : []

export const isRow = (value: unknown): value is readonly unknown[] => Array.isArray(value)

export function itemWith(item: unknown, field: string, value: unknown): unknown {
  if (isRow(item)) return item.map((cell, at) => (String(at) === field ? value : cell))
  return typeof item === "object" && item !== null ? { ...item, [field]: value } : value
}

export const itemFields = (item: unknown): readonly (readonly [string, unknown])[] =>
  typeof item === "object" && item !== null ? Object.entries(item) : [["", item]]
