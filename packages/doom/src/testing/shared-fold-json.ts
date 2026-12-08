import type { Doom } from "../model/index.js"
import { foldToJson } from "../model/index.js"

export function sharedFoldJson(fold: Doom): Readonly<Record<string, unknown>> {
  const { onces: _onces, ...shared } = foldToJson(fold) as Readonly<Record<string, unknown>>
  return shared
}
