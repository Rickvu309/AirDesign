import type { Doom } from "../doom.js"
import { foldToJson } from "../fold-json.js"

export function sharedFoldJson(fold: Doom): Readonly<Record<string, unknown>> {
  const { onces: _onces, ...shared } = foldToJson(fold) as Readonly<Record<string, unknown>>
  return shared
}
