import { productDefaults } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { AiraIcon } from "@/aira-body/aira-icon"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { homeCopy } from "@/copy/home-copy"
import { FileSize, sizeNote } from "@/decks/page-size"
import { ProductGlyph } from "@/decks/product-mark"
import { buildSettings } from "@/lib/build-settings"
import type { NewFile } from "@/lib/new-file"

export type NewFileActions = { onNew?: ((file: NewFile) => void) | undefined }

const kinds: readonly Product[] = buildSettings.films ? ["deck", "page", "motion"] : ["deck", "page"]

const tappable = "pointer-coarse:min-h-11"

function Sizes({ product, onNew }: NewFileActions & { readonly product: Product }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={tappable}>
        <ProductGlyph product={product} size={16} />
        {homeCopy.kinds[product]}
      </DropdownMenuSubTrigger>
      <DropdownMenuContent side="inline-end" alignOffset={-4} className="w-max">
        <DropdownMenuItem className={tappable} onClick={() => onNew?.({ product })}>
          <AiraIcon size={16} />
          {homeCopy.autoSize}
          <span className={sizeNote}>{homeCopy.autoSizeNote}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {productDefaults[product].formats.map((format) => (
          <DropdownMenuItem key={format} className={tappable} onClick={() => onNew?.({ product, format })}>
            <FileSize product={product} format={format} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenuSub>
  )
}

export function NewFileButton({ onNew }: NewFileActions) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button variant="signature" data-snow="button" size="new-file" type="button" />}>
        <svg width="14" height="14" viewBox="0 0 14 14" className="size-3.5" aria-hidden="true">
          <path
            d="M7 2.92 V11.08 M2.92 7 H11.08"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.28"
            strokeLinecap="round"
          />
        </svg>
        {homeCopy.newFile}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max min-w-28">
        {kinds.map((product) => (
          <Sizes key={product} product={product} onNew={onNew} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
