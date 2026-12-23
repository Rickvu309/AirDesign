import { readUrl } from "./platform/resource.js"

const localBase = "http://127.0.0.1"

export function readTarget(raw: string | undefined): URL | undefined {
  if (raw === undefined || !raw.startsWith("/")) return undefined
  const target = readUrl(raw, localBase)
  return target?.origin === localBase ? target : undefined
}
