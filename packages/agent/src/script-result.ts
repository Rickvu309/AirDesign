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

const mostCut = 4

const plain = (words: string) => words.replaceAll("\\", "")

export function unsaid(cut: Iterable<readonly string[]>, said: unknown): readonly string[] {
  const told = plain(JSON.stringify(said) ?? "")
  const notes = [...new Set([...cut].flat())].filter((note) => !told.includes(plain(note)))
  const more = notes.length - mostCut
  return [...notes.slice(0, mostCut), ...(more > 0 ? [`${String(more)} more: return each draw's left.`] : [])]
}
