import { BlockPropertyError } from "../../tree/index.js"

export const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)!}`
export const fail = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `figure: ${note}`)
}
export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
export const exact = (
  raw: Readonly<Record<string, unknown>>,
  field: string,
  keys: readonly string[],
  shape: string,
) => {
  const extra = Object.keys(raw).filter((key) => !keys.includes(key))
  if (extra.length > 0) fail(field, `${shape}; drop ${listed(extra)}`)
}
