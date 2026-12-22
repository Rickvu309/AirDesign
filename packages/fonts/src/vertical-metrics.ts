import table from "./vertical-metrics.json" with { type: "json" }
import { resolveFont } from "./source.js"

const families: Readonly<Record<string, readonly number[]>> = table.families

export function verticalMetrics(
  font: string,
): { readonly ascent: number; readonly descent: number; readonly xHeight?: number } | undefined {
  const family = resolveFont(font)?.family
  const [ascent, descent, xHeight] = family === undefined ? [] : (families[family] ?? [])
  if (ascent === undefined || descent === undefined) return undefined
  return xHeight === undefined ? { ascent, descent } : { ascent, descent, xHeight }
}
