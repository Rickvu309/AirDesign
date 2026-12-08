import type { Intent } from "@airdesign/doom"
import { compileIntents } from "@airdesign/doom"
import { applyEdit } from "@airdesign/doom"
import { type DeckLook, deckOf } from "@airdesign/doom"
import type { Author, Doom, Write } from "@airdesign/doom"
import { type NodeId, rev } from "@airdesign/doom"
import { isRefusal } from "@airdesign/doom"
import type { Measure } from "@airdesign/doom"
import type { PlacementRules } from "@airdesign/doom"
import { type StartLayout, titleOnlyWrites, titleSlideWrites } from "./slide-placeholders.js"
import type { SlideContent } from "@airdesign/doom"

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
  { theme, size, values }: DeckLook,
  placement: PlacementRules,
  starts: StartLayout,
) {
  if (start === "blank") return []
  const defaults = placement.defaults(theme, size, values)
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
  starts: StartLayout,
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
