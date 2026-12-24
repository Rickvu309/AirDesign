import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EditorMenuContent } from "@/components/ui/editor-menu"
import { deckActionsOf, productCopy } from "@/copy/product-copy"
import { templateCopy } from "@/copy/template-copy"
import { nameReading } from "./deck-name-edit"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { editorFileCopy } from "@/copy/editor-copy"
import { useOpenProduct } from "@/lib/open-product"

export function DeckTitleEdit({
  title,
  onRename,
  onMakeTemplate,
  onTrash,
  className,
  fieldClassName,
}: {
  title: string
  onMakeTemplate?: () => void
  onTrash?: () => void
  onRename: (name: string) => void
  className?: string
  fieldClassName?: string
}) {
  const product = useOpenProduct()
  const [draft, setDraft] = useState<string | null>(null)
  const [words, setWords] = useState<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const renaming = useRef(false)
  const closed = useRef(false)
  const returnFocus = useRef(false)

  useEffect(() => {
    if (draft === null && returnFocus.current) {
      returnFocus.current = false
      trigger.current?.focus()
    }
  }, [draft])

  function close(restoreFocus = false) {
    returnFocus.current = restoreFocus
    closed.current = true
    setDraft(null)
    setWords(null)
  }

  function save(text: string, quiet: boolean) {
    if (closed.current) return
    const reading = nameReading(product, text)
    if (!reading.ok) {
      if (quiet) close()
      else setWords(reading.words)
      return
    }
    close(!quiet)
    if (reading.name !== title) onRename(reading.name)
  }

  function rename() {
    closed.current = false
    setDraft(title)
  }

  if (draft === null) {
    return (
      <span className={cn("flex min-w-0 items-center text-[length:var(--type-dense)]", className)}>
        <Button
          variant="editable-label"
          ref={trigger}
          type="button"
          aria-label={`${editorFileCopy[product].rename}: ${title}`}
          onClick={rename}
          className="min-w-0 max-w-full shrink"
        >
          {title}
        </Button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger
            aria-label={deckActionsOf(title)}
            className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-black/4 max-xl:w-5"
          >
            <EditorIcon name="chev" size={14} tone="faint" />
          </DropdownMenuTrigger>
          <EditorMenuContent
            side="bottom"
            align={onTrash ? "start" : "end"}
            className={onTrash ? undefined : "w-fit min-w-28"}
            sideOffset={4}
            finalFocus={() => {
              if (!renaming.current) return true
              renaming.current = false
              return input.current
            }}
          >
            <DropdownMenuItem
              onClick={() => {
                renaming.current = true
                rename()
              }}
              variant="editor"
            >
              {productCopy.rename}
            </DropdownMenuItem>
            {onMakeTemplate === undefined ? null : (
              <DropdownMenuItem onClick={onMakeTemplate} variant="editor">
                {templateCopy.makeTemplate}
              </DropdownMenuItem>
            )}
            {onTrash === undefined ? null : (
              <>
                <DropdownMenuSeparator className="mx-0 bg-quiet" />
                <DropdownMenuItem onClick={onTrash} variant="editor">
                  {productCopy.moveToTrash}
                </DropdownMenuItem>
              </>
            )}
          </EditorMenuContent>
        </DropdownMenu>
      </span>
    )
  }
  return (
    <span
      className={cn(
        "relative flex min-w-0 flex-1 text-[length:var(--type-dense)] [--focus-ring-offset:0px]",
        className,
        fieldClassName,
      )}
    >
      <Input
        variant="editable-label"
        ref={input}
        autoFocus
        data-deck-name-field
        aria-label={editorFileCopy[product].name}
        aria-invalid={words !== null}
        aria-describedby={words === null ? undefined : "deck-name-words"}
        value={draft}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setDraft(event.currentTarget.value)
          setWords(null)
        }}
        onBlur={(event) => save(event.currentTarget.value, true)}
        onKeyDown={(event) => {
          if (composing(event)) return
          if (event.key === "Enter") {
            event.preventDefault()
            save(event.currentTarget.value, false)
          }
          if (event.key === "Escape") {
            event.preventDefault()
            close(true)
          }
        }}
        className="h-7 flex-1"
      />
      {words === null ? null : (
        <span
          id="deck-name-words"
          role="alert"
          className="absolute top-8 left-0 z-10 w-max max-w-55 rounded-md bg-background px-2 py-1.5 text-[length:var(--type-dense)] leading-[var(--leading-body)] text-danger-text shadow-[0_0_0_1px_var(--field-edge),0_4px_12px_var(--black-6)]"
        >
          {words}
        </span>
      )}
    </span>
  )
}
