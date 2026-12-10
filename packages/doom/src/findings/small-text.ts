import { type Measure, spend, type Tally } from "../layout/index.js"
import type { NodeId, ResolvedLine, Text, Theme } from "../model/index.js"

export type Wraps = { readonly lines: number; readonly now: number; readonly wide: number; readonly keep: number }

export type SmallText = {
  readonly code: "small-text"
  readonly node: NodeId
  readonly size: number
  readonly min: number
  readonly wraps?: Wraps
}

type Reader = { readonly measure: Measure; readonly theme: Theme; readonly tally: Tally }

function wrapsAt({ measure, theme, tally }: Reader, text: Text, min: number, now: number, width: number) {
  if (text.wrap === "none" || text.resize === "widthAndHeight") return undefined
  spend(tally, 3_000 + 8 * text.chars.length)
  const own = theme.textStyles[text.style]?.size ?? min
  const grown = { ...text, spans: text.spans.map((span) => ({ ...span, size: Math.max(span.size ?? own, min) })) }
  const lines = measure(grown, theme, width).lines.length
  if (lines <= now) return undefined
  const wide = now === 1 ? measure(grown, theme, null).w : (width * lines) / now
  return { lines, now, wide: Math.ceil(wide), keep: Math.floor((text.chars.length * width) / wide) }
}

export function smallText(
  reader: Reader,
  node: NodeId,
  text: Text,
  lines: readonly ResolvedLine[],
  { min, width }: { readonly min: number; readonly width: number | null },
): SmallText | undefined {
  const sizes = lines.flatMap((line) => line.runs.filter((run) => run.text.trim() !== "").map((run) => run.size))
  const size = Math.min(...sizes)
  if (sizes.length === 0 || size >= min) return undefined
  const wraps = width === null ? undefined : wrapsAt(reader, text, min, lines.length, width)
  return { code: "small-text", node, size, min, ...(wraps === undefined ? {} : { wraps }) }
}
