import { productDefaults } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { homeCopy, productWords } from "@/copy/home-copy"
import { PageSize } from "@/decks/page-size"
import { ProductGlyph } from "@/decks/product-mark"
import { buildSettings } from "@/lib/build-settings"
import type { NewFile } from "@/lib/new-file"

export type NewFileActions = { onNew?: (file: NewFile) => void }

const oneSize: readonly Product[] = buildSettings.films ? ["deck", "motion"] : ["deck"]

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
      <DropdownMenuContent align="end" className="w-56">
        {oneSize.map((product) => (
          <DropdownMenuItem key={product} onClick={() => onNew?.({ product })}>
            <ProductGlyph product={product} size={16} />
            {productWords[product].mark}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{productWords.page.mark}</DropdownMenuLabel>
          {productDefaults.page.formats.map((format) => (
            <DropdownMenuItem key={format} onClick={() => onNew?.({ product: "page", format })}>
              <PageSize format={format} />
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
