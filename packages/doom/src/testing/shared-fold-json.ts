import type { Doom } from "../model/doom.js"
import { foldToJson } from "../model/fold-json.js"

export function sharedFoldJson(fold: Doom): Readonly<Record<string, unknown>> {
  const { onces: _onces, ...shared } = foldToJson(fold) as Readonly<Record<string, unknown>>
  return shared
}
