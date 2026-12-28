import { pageFormats } from "@airdesign/catalog/page-format"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { homeCopy, pageSizeWords } from "@/copy/home-copy"
import { DeckGlyph } from "@/decks/deck-glyph"
import { FileShape, PageSize } from "@/decks/page-size"
import { ProductGlyph } from "@/decks/product-mark"
import { useVideosOpen } from "@/lib/new-file"
import type { StartOfRequest } from "@/decks/request-words/start-of-request"

export function FileChoice({ file, onChoose }: { file: StartOfRequest; onChoose: (file: StartOfRequest) => void }) {
  const withVideos = useVideosOpen()
  const chosen = file.product === "page" ? file.format : file.product
  const name = file.product === "page" ? homeCopy.pageOf(pageSizeWords[file.format].name) : homeCopy.kinds[file.product]
  function choose(value: string) {
    const format = pageFormats.find((each) => each === value)
    onChoose(format ? { product: "page", format } : { product: value === "motion" ? "motion" : "deck" })
  }
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="quiet"
            size="compact"
            type="button"
            className="-ml-2"
            data-file-choice={chosen}
            aria-label={homeCopy.makes(name)}
          />
        }
      >
        {chosen === "motion" ? <ProductGlyph product="motion" size={16} /> : <FileShape of={chosen} />}
        {name}
        <DeckGlyph name="chevron" size={12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-max">
        <DropdownMenuRadioGroup value={chosen} onValueChange={choose}>
          <DropdownMenuRadioItem value="deck" closeOnClick>
            <FileShape of="deck" />
            {homeCopy.kinds.deck}
          </DropdownMenuRadioItem>
          {withVideos && (
            <DropdownMenuRadioItem value="motion" closeOnClick>
              <ProductGlyph product="motion" size={16} />
              {homeCopy.kinds.motion}
            </DropdownMenuRadioItem>
          )}
          <DropdownMenuGroup>
            <DropdownMenuLabel>{homeCopy.kinds.page}</DropdownMenuLabel>
            {pageFormats.map((format) => (
              <DropdownMenuRadioItem key={format} value={format} closeOnClick>
                <PageSize format={format} />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
