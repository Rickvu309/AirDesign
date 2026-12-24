import type { Product } from "@airdesign/doom"
import { Button } from "@/components/ui/button"
import { homeCopy, productWords } from "@/copy/home-copy"
import { DeckGlyph } from "@/decks/deck-glyph"
import { productGlyphs } from "@/decks/product-mark"
import { cn } from "@/lib/class-names"

export function ProductFilter({
  products,
  chosen,
  mobile,
  onChoose,
}: {
  products: readonly Product[]
  chosen: Product | undefined
  mobile: boolean
  onChoose: (product: Product | undefined) => void
}) {
  return (
    <div
      role="group"
      aria-label={homeCopy.filter}
      className={cn("flex w-fit items-center gap-0.5 rounded-lg bg-canvas p-0.5", mobile ? "mt-3" : "mt-6")}
    >
      {[undefined, ...products].map((product) => (
        <Button
          key={product ?? "all"}
          type="button"
          variant="panel-tab"
          size={mobile ? "action" : "sm"}
          className={mobile ? "h-10" : undefined}
          aria-pressed={chosen === product}
          onClick={() => onChoose(product)}
        >
          {product && <DeckGlyph name={productGlyphs[product]} size={14} />}
          {product ? productWords[product].filter : homeCopy.filterAll}
        </Button>
      ))}
    </div>
  )
}
