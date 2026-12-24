import type { Measure } from "../layout/index.js"
import type { ResolvedLine } from "../model/index.js"
import type { Text } from "../model/index.js"
import type { Theme } from "../model/index.js"

const words = new Intl.Segmenter(undefined, { granularity: "word" })

const wordsIn = (said: string) => [...words.segment(said)].filter((word) => word.isWordLike).length

const widenStep = 8
const breathing = 24

const paragraphAt = (chars: string, at: number) => chars.slice(0, at).split("\n").length - 1

function paragraphsEndingAlone(chars: string, lines: readonly ResolvedLine[]): ReadonlySet<number> {
  const alone = new Set<number>()
  for (const [at, line] of lines.entries()) {
    const previous = lines[at - 1]
    const next = lines[at + 1]
    if (previous === undefined || chars.slice(previous.start, line.start).includes("\n")) continue
    if (next !== undefined && !chars.slice(line.start, next.start).includes("\n")) continue
    if (wordsIn(chars.slice(line.start, next?.start ?? chars.length)) === 1) alone.add(paragraphAt(chars, line.start))
  }
  return alone
}

export function loneWordExtra(
  measure: Measure,
  theme: Theme,
  text: Text,
  lines: readonly ResolvedLine[],
  width: number,
  scale = 1,
): number | undefined {
  const step = Math.max(1, Math.round(widenStep * scale))
  const room = Math.round(breathing * scale)
  const alone = paragraphsEndingAlone(text.chars, lines)
  if (alone.size === 0) return undefined
  const paras = text.chars.split("\n").map((_, at) => ({ ...text.paras[at], wrap: "pretty" as const }))
  const kept = paragraphsEndingAlone(text.chars, measure({ ...text, paras }, theme, width).lines)
  const lone = [...alone].find((paragraph) => !kept.has(paragraph))
  if (lone === undefined) return undefined
  const full = measure(text, theme, null).lines.find((line) => paragraphAt(text.chars, line.start) === lone)
  if (full === undefined) return 0
  const most = Math.max(0, Math.ceil(full.x + full.ink + (text.padding?.r ?? 0) - width)) + room
  const inset = (text.padding?.l ?? 0) + (text.padding?.r ?? 0)
  const clears = (extra: number) => {
    const laid = measure(text, theme, width + extra).lines
    return (
      laid.every((line) => line.ink <= width + extra - inset - room) &&
      [...paragraphsEndingAlone(text.chars, laid)].every((paragraph) => paragraph !== lone && alone.has(paragraph))
    )
  }
  for (let extra = step; extra < most; extra += step) if (clears(extra)) return extra
  return most
}
