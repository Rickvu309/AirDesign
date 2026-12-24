import type { Product } from "@airdesign/doom"
import { Button } from "@/components/ui/button"
import { homeCopy, productWords } from "@/copy/home-copy"
import { ProductGlyph } from "@/decks/product-mark"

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
      className="flex w-fit shrink-0 items-center gap-0.5 rounded-lg bg-canvas p-0.5"
    >
      {[undefined, ...products].map((product) => (
        <Button
          key={product ?? "all"}
          type="button"
          variant="panel-tab"
          size={mobile ? "default" : "sm"}
          className={mobile ? "h-10" : undefined}
          aria-pressed={chosen === product}
          onClick={() => onChoose(product)}
        >
          {product && (
            <span className={mobile ? "flex max-[359px]:hidden" : "flex max-lg:hidden"}>
              <ProductGlyph product={product} size={14} />
            </span>
          )}
          {product ? productWords[product].filter : homeCopy.filterAll}
        </Button>
      ))}
    </div>
  )
}
