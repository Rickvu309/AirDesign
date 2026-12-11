import { resultChars } from "./budget.js"
import type { ScriptEnd } from "./script-pool.js"

export function resultOf(end: Extract<ScriptEnd, { ok: true }>): { readonly result?: unknown; readonly cut?: string } {
  if (end.result === undefined) return {}
  const text = JSON.stringify(end.result) ?? ""
  if (text.length <= resultChars) return { result: end.result }
  return {
    result: `${text.slice(0, resultChars)}…`,
    cut: `The result was cut at ${resultChars.toLocaleString("en")} characters: return less, or read in parts.`,
  }
}
