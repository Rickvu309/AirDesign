import type { Product } from "@airdesign/doom"
import { productWords } from "@/copy/home-copy"
import { DeckGlyph } from "@/decks/deck-glyph"

export const productGlyphs = { deck: "deck", page: "page" } as const satisfies Readonly<Record<Product, string>>

export function ProductMark({ product, id }: { product: Product; id?: string | undefined }) {
  return (
    <span
      id={id}
      data-product-mark={product}
      role="img"
      aria-label={productWords[product].mark}
      className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
    >
      <DeckGlyph name={productGlyphs[product]} size={16} />
    </span>
  )
}
