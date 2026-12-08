import type { Intent } from "../intents/index.js"
import { compileIntents } from "../intents/index.js"
import { applyEdit } from "../history/index.js"
import { type DeckLook, deckOf } from "../model/index.js"
import type { Author, Doom, Write } from "../model/index.js"
import { type NodeId, rev } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import type { Measure } from "../layout/index.js"
import type { PlacementRules } from "../intents/index.js"
import { titleOnlyWrites, titleSlideWrites } from "./slide-placeholders.js"
import type { SlideContent, StartRules } from "../intents/index.js"

export const slideStarts = ["title", "text", "grid", "blank"] as const
export type SlideStart = (typeof slideStarts)[number] | "titleOnly"

const author: Author = { kind: "person", id: "slide-start" }

function contentOf(start: SlideStart, slide: NodeId, content: SlideContent, look: DeckLook): readonly Intent[] {
  const intents = start === "text" || start === "grid" ? content(look)[start] : []
  return intents.map((intent) => ({ ...intent, parent: slide }) as Intent)
}

function placeholdersOf(
  start: SlideStart,
  slide: NodeId,
  mint: () => NodeId,
  { theme, size }: DeckLook,
  placement: PlacementRules,
  starts: StartRules,
) {
  if (start === "blank") return []
  const defaults = placement.defaults(theme, size)
  return start === "title"
    ? titleSlideWrites(slide, mint, size, starts, defaults)
    : titleOnlyWrites(slide, mint, size, starts, defaults)
}

export function slideStartWrites(
  doom: Doom,
  slide: NodeId,
  mint: () => NodeId,
  start: SlideStart,
  placement: PlacementRules,
  starts: StartRules,
  content: SlideContent,
  measure?: Measure,
): readonly Write[] {
  const placeholders = placeholdersOf(start, slide, mint, deckOf(doom), placement, starts)
  const placed = applyEdit(doom, { once: "slide-start", author, writes: placeholders, rev: rev(doom.rev + 1) })
  if (isRefusal(placed)) return placeholders
  const intents = contentOf(start, slide, content, deckOf(doom))
  if (intents.length === 0) return placeholders
  const compiled = compileIntents(placed, intents, {
    author,
    once: "slide-start-content",
    mint,
    placement,
    starts,
    ...(measure === undefined ? {} : { measure }),
  })
  return "refused" in compiled ? placeholders : [...placeholders, ...compiled.edit.writes]
}
