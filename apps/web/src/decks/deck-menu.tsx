import { useRef, type ReactNode } from "react"
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem } from "@/components/ui/context-menu"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { deckActionsOf, productCopy, starOf, unstarOf } from "@/copy/product-copy"
import { templateCopy } from "@/copy/template-copy"
import { DeckGlyph } from "@/decks/deck-glyph"
import { StarButton } from "@/decks/star-button"

type DeckMenuProps = {
  name: string
  onTrash: (pointer: boolean) => void
  onMakeTemplate?: (() => void) | undefined
  onRename?: (() => void) | undefined
}

export function DeckMenu({ name, onTrash, onMakeTemplate, onRename }: DeckMenuProps) {
  const renames = useRef(false)
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button variant="ghost-line" size="icon-sm" aria-label={deckActionsOf(name)} />}>
        <DeckGlyph name="more" size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-auto"
        finalFocus={() => {
          const returns = !renames.current
          renames.current = false
          return returns
        }}
      >
        {onRename === undefined ? null : (
          <DropdownMenuItem
            onClick={() => {
              renames.current = true
              onRename()
            }}
          >
            {productCopy.rename}
          </DropdownMenuItem>
        )}
        {onMakeTemplate === undefined ? null : (
          <DropdownMenuItem onClick={onMakeTemplate}>{templateCopy.makeTemplate}</DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={(event) => onTrash(event.detail > 0)}>{productCopy.moveToTrash}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type DeckActionProps = DeckMenuProps & {
  starred: boolean
  onStar: () => void
}

export function DeckRowMenu({
  children,
  name,
  starred,
  onStar,
  onTrash,
  onMakeTemplate,
}: DeckActionProps & { children: ReactNode }) {
  const trigger = useRef<HTMLDivElement>(null)
  return (
    <ContextMenu>
      <ContextMenuTrigger ref={trigger}>{children}</ContextMenuTrigger>
      <ContextMenuContent
        anchor={() => trigger.current?.querySelector("h2") ?? null}
        side="bottom"
        align="start"
        sideOffset={4}
        finalFocus={() => trigger.current?.querySelector("a") ?? false}
      >
        <ContextMenuItem onClick={onStar}>{starred ? unstarOf(name) : starOf(name)}</ContextMenuItem>
        {onMakeTemplate === undefined ? null : (
          <ContextMenuItem onClick={onMakeTemplate}>{templateCopy.makeTemplate}</ContextMenuItem>
        )}
        <ContextMenuItem onClick={(event) => onTrash(event.detail > 0)}>{productCopy.moveToTrash}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

export function DeckActions({ name, starred, onStar, onTrash, onMakeTemplate, onRename }: DeckActionProps) {
  return (
    <div className="flex items-center gap-0.5">
      <StarButton name={name} starred={starred} onClick={onStar} />
      <DeckMenu name={name} onTrash={onTrash} onMakeTemplate={onMakeTemplate} onRename={onRename} />
    </div>
  )
}
