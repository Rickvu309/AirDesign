import { productDefaults } from "@airdesign/catalog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { homeCopy } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"
import { DeckGlyph } from "@/decks/deck-glyph"
import { PageSize } from "@/decks/page-size"
import { buildSettings } from "@/lib/build-settings"
import type { NewFile } from "@/lib/new-file"

export type NewDeckActions = { onNew?: (file: NewFile) => void }

export function NewDeckButton({ onNew }: NewDeckActions) {
  return (
    <div className="flex items-center gap-2 max-lg:gap-1">
      <Button
        variant="signature"
        data-snow="button"
        size="new-deck"
        type="button"
        onClick={() => onNew?.({ product: "deck" })}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" className="size-3.5" aria-hidden="true">
          <path
            d="M7 2.92 V11.08 M2.92 7 H11.08"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.28"
            strokeLinecap="round"
          />
        </svg>
        {productCopy.newDeck}
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={<Button variant="outline-field" type="button" aria-label={homeCopy.newPage} size="new-page" />}
        >
          <span className="max-lg:hidden">{homeCopy.newPage}</span>
          <DeckGlyph name="chevron" size={12} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{homeCopy.newPage}</DropdownMenuLabel>
            {productDefaults.page.formats.map((format) => (
              <DropdownMenuItem key={format} onClick={() => onNew?.({ product: "page", format })}>
                <PageSize format={format} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {buildSettings.films ? (
        <Button variant="outline-field" type="button" size="new-page" onClick={() => onNew?.({ product: "motion" })}>
          {homeCopy.newFilm}
        </Button>
      ) : null}
    </div>
  )
}
