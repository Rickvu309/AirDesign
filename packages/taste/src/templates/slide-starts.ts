import type { Intent } from "@airdesign/doom"
import { compileIntents } from "@airdesign/doom"
import { applyEdit } from "@airdesign/doom"
import { type DeckLook, deckOf, deckProduct } from "@airdesign/doom"
import type { Author, Defaults, Doom, Product, Write } from "@airdesign/doom"
import { type NodeId, rev } from "@airdesign/doom"
import { isRefusal } from "@airdesign/doom"
import type { Measure } from "@airdesign/doom"
import type { PlacementRules } from "@airdesign/doom"
import { type StartLayout, titleOnlyWrites, titleSlideWrites } from "./slide-placeholders.js"
import type { SlideContent } from "@airdesign/doom"

export const slideStarts = ["title", "text", "grid", "blank"] as const
export type SlideStart = (typeof slideStarts)[number] | "titleOnly"

type ProductStart = {
  readonly first: {
    readonly name: string
    readonly writes: (
      slide: NodeId,
      mint: () => NodeId,
      size: DeckLook["size"],
      starts: StartLayout,
      defaults: Defaults,
    ) => readonly Write[]
  }
  readonly layouts: readonly (typeof slideStarts)[number][]
  readonly added: SlideStart
}

export const productStarts: Readonly<Record<Product, ProductStart>> = {
  deck: { first: { name: "Title", writes: titleSlideWrites }, layouts: slideStarts, added: "titleOnly" },
  page: { first: { name: "Page 1", writes: () => [] }, layouts: [], added: "blank" },
  motion: { first: { name: "Shot 1", writes: () => [] }, layouts: [], added: "blank" },
}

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
  asked: SlideStart | undefined,
  placement: PlacementRules,
  starts: StartLayout,
  content: SlideContent,
  measure?: Measure,
): readonly Write[] {
  const { layouts, added } = productStarts[deckProduct(doom)]
  const start = layouts.find((layout) => layout === asked) ?? added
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
