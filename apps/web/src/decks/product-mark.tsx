import type { Product } from "@airdesign/doom"
import { productWords } from "@/copy/home-copy"
import { DeckGlyph } from "@/decks/deck-glyph"

const productGlyphs = { deck: "deck", page: "page" } as const satisfies Readonly<Record<Product, string>>

export function ProductGlyph({ product, size }: { product: Product; size: number }) {
  return <DeckGlyph name={productGlyphs[product]} size={size} />
}

export function ProductMark({ product, id }: { product: Product; id?: string | undefined }) {
  return (
    <span
      id={id}
      data-product-mark={product}
      role="img"
      aria-label={productWords[product].mark}
      className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
    >
      <ProductGlyph product={product} size={16} />
    </span>
  )
}
