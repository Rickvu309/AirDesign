import { type Measure, spend, type Tally } from "../layout/index.js"
import type { NodeId, ResolvedLine, Text, Theme } from "../model/index.js"

export type Wraps = { readonly lines: number; readonly now: number; readonly wide?: number; readonly keep: number }

export type SmallText = {
  readonly code: "small-text"
  readonly node: NodeId
  readonly size: number
  readonly min: number
  readonly wraps?: Wraps
}

type Reader = { readonly measure: Measure; readonly theme: Theme; readonly tally: Tally }

type Room = { readonly width: number; readonly reach: number }

function wrapsAt({ measure, theme, tally }: Reader, text: Text, min: number, now: number, { width, reach }: Room) {
  if (text.wrap === "none" || text.resize === "widthAndHeight") return undefined
  spend(tally, 3_000 + 8 * text.chars.length)
  const own = theme.textStyles[text.style]?.size ?? min
  const grown = { ...text, spans: text.spans.map((span) => ({ ...span, size: Math.max(span.size ?? own, min) })) }
  const lines = measure(grown, theme, width).lines.length
  if (lines <= now) return undefined
  const wide = now === 1 ? measure(grown, theme, null).w : (width * lines) / now
  const keep = Math.floor((text.chars.length * width) / wide)
  return { lines, now, ...(wide <= reach ? { wide: Math.ceil(wide) } : {}), keep }
}

export function smallText(
  reader: Reader,
  node: NodeId,
  text: Text,
  lines: readonly ResolvedLine[],
  { min, room }: { readonly min: number; readonly room: Room | null },
): SmallText | undefined {
  const sizes = lines.flatMap((line) => line.runs.filter((run) => run.text.trim() !== "").map((run) => run.size))
  const size = Math.min(...sizes)
  if (sizes.length === 0 || size >= min) return undefined
  const wraps = room === null ? undefined : wrapsAt(reader, text, min, lines.length, room)
  return { code: "small-text", node, size, min, ...(wraps === undefined ? {} : { wraps }) }
}
