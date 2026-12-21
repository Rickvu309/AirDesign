import type { IntentColor } from "./intent-read.js"
import { type Color, namedColor, readHex } from "../model/index.js"

export function colorOf(color: IntentColor): Color {
  if (color.startsWith("#")) return readHex(color)
  const parsed = namedColor(color)
  if (parsed === undefined) throw new Error(`Invalid intent colour ${color}`)
  return parsed
}
