import type { ScriptEnd } from "./script-pool.js"

export function resultOf(
  end: Extract<ScriptEnd, { ok: true }>,
  chars: number,
): { readonly result?: unknown; readonly cut?: string } {
  if (end.result === undefined) return {}
  const text = JSON.stringify(end.result) ?? ""
  if (text.length <= chars) return { result: end.result }
  return {
    result: `${text.slice(0, chars)}…`,
    cut: `The result was cut at ${chars.toLocaleString("en")} characters: return less, or read in parts.`,
  }
}
