import { type Reader, describe, naming, reject } from "./read-kit.js"
import { categoryOf, fitsVariable, oldVariableNames, type VariableValue } from "./variables.js"

export type DeckValues = Readonly<Record<string, VariableValue>>
export type ValueWriteKey = `values.${string}`

export const valueLimits = { count: 256, name: 80 } as const

const namePattern = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9-]{1,40}){1,5}$/
const writePrefix = "values."
const themeHeld = /^(color\.palette\.|font\.(heading|body)$|text\.|leading\.|tracking\.|shadow\.)/

export type ValueNameFault = "name" | "theme" | "category"

export function valueNameFault(name: string): ValueNameFault | undefined {
  if (name.length > valueLimits.name || !namePattern.test(name) || Object.hasOwn(oldVariableNames, name)) return "name"
  if (themeHeld.test(name)) return "theme"
  return categoryOf(name) === undefined ? "category" : undefined
}

export const isValueWriteKey = (key: string): key is ValueWriteKey => key.startsWith(writePrefix)

export function readValueWriteKey(raw: unknown): ValueWriteKey | undefined {
  if (typeof raw !== "string" || !isValueWriteKey(raw)) return undefined
  return valueNameFault(raw.slice(writePrefix.length)) === undefined ? raw : undefined
}

export const valueOf = (key: ValueWriteKey): string => key.slice(writePrefix.length)

export const valueWriteKey = (name: string): ValueWriteKey => `${writePrefix}${name}`

export function readDeckValue(name: string, raw: unknown): VariableValue {
  if (valueNameFault(name) !== undefined || !fitsVariable(name, raw)) return reject()
  return raw as VariableValue
}

export const readDeckValues: Reader<DeckValues> = describe(
  (raw: unknown): DeckValues => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return reject()
    const names = Object.keys(raw)
    if (names.length === 0) return reject()
    if (names.length > valueLimits.count) return naming(names[valueLimits.count]!, () => reject("limit"))
    const read: Record<string, VariableValue> = {}
    for (const name of names)
      read[name] = naming(name, () => readDeckValue(name, (raw as Record<string, unknown>)[name]))
    return read
  },
  () => ({
    values: { name: namePattern.source, count: valueLimits.count, length: valueLimits.name, theme: themeHeld.source },
  }),
)

export function withDeckValue(
  map: DeckValues | undefined,
  name: string,
  value: VariableValue | null,
): DeckValues | undefined {
  const next: Record<string, VariableValue> = { ...map }
  if (value === null) delete next[name]
  else next[name] = value
  return Object.keys(next).length === 0 ? undefined : next
}

export const fitsDeckValues = (map: DeckValues | undefined): boolean =>
  Object.keys(map ?? {}).length <= valueLimits.count
