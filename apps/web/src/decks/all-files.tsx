import { readDeckName } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { deckTime } from "@/copy/deck-time-copy"
import { editorFileCopy } from "@/copy/editor-copy"
import { homeCopy } from "@/copy/home-copy"
import { nameTooLongOf, productCopy } from "@/copy/product-copy"
import { deckPath, matchIn, productOf, shapeOf, type ListedDeck, type marker } from "@/decks/deck-listing"
import { DeckActions } from "@/decks/deck-menu"
import { BoxedThumbnail } from "@/decks/deck-thumbnail"
import { FilesWall, type WallFile } from "@/decks/files-wall/files-wall"
import { ProductMark } from "@/decks/product-mark"
import { cn } from "@/lib/class-names"

type File = ListedDeck & { readonly doom: { readonly rev: number } }

function readName(text: string, file: File | undefined) {
  const name = readDeckName(text)
  if (name !== undefined) return { ok: true, name } as const
  const long = [...text.trim()].length > limits.name
  const words = long ? nameTooLongOf(limits.name) : editorFileCopy[productOf(file ?? {})].nameEmpty
  return { ok: false, words } as const
}

export function AllFilesSkeleton({ mobile }: { readonly mobile: boolean }) {
  return (
    <div className={cn("mt-14 flex", mobile ? "gap-2.5" : "gap-4")} data-loading="true" aria-busy="true">
      {(mobile ? [0] : [0, 1, 2]).map((key) => (
        <article key={key} aria-hidden="true" className="min-w-0 flex-1">
          <Skeleton tone="line" className="aspect-video w-full" />
          <Skeleton tone="line" className="mt-3 h-4 w-3/5" />
          <Skeleton tone="line" className="mt-1.5 h-3.5 w-2/5" />
        </article>
      ))}
    </div>
  )
}

export function NoFiles({ mobile, onMake }: { readonly mobile: boolean; readonly onMake?: (() => void) | undefined }) {
  return (
    <div className="mt-8" data-snow="box">
      <Card
        className="w-full"
        title={productCopy.noDecksTitle}
        description={mobile ? undefined : productCopy.noDecksBody}
        actions={
          onMake && (
            <Button size="sm" onClick={onMake}>
              {homeCopy.makeFirstFile}
            </Button>
          )
        }
      />
    </div>
  )
}

export function AllFiles<Listed extends File>({
  files,
  query,
  mobile,
  now,
  mark,
  empty,
  onStar,
  onTrash,
  onMakeTemplate,
  onRename,
}: {
  readonly files: readonly Listed[]
  readonly query: string
  readonly mobile: boolean
  readonly now: () => number
  readonly mark: ReturnType<typeof marker>
  readonly empty: ReactNode
  readonly onStar: (file: Listed) => void
  readonly onTrash: (file: Listed, focuses: boolean, pointer?: boolean) => Promise<void>
  readonly onMakeTemplate: (file: Listed) => void
  readonly onRename: (file: Listed, name: string) => void
}) {
  const [renaming, setRenaming] = useState<string>()
  const fileOf = (id: string) => files.find(({ deck }) => deck === id)
  function drop(id: string, to: "trash" | "starred") {
    const file = fileOf(id)
    if (file === undefined) return undefined
    if (to === "trash") return onTrash(file, false)
    if (file.starred !== true) onStar(file)
    return undefined
  }
  function onWall(file: Listed): WallFile {
    const time = deckTime(file.edited, now())
    const made = mark(file)
    const starred = file.starred === true
    return {
      deck: file.deck,
      name: file.name,
      found: matchIn(file.name, query),
      edited: { long: time.card, short: time.short },
      href: deckPath(file),
      ratio: shapeOf(file),
      starred,
      mark: made && ((id) => <ProductMark id={id} product={made} />),
      preview: (box) => <BoxedThumbnail deck={file.deck} rev={file.doom.rev} name={file.name} {...box} />,
      actions: mobile ? undefined : (
        <DeckActions
          name={file.name}
          starred={starred}
          onStar={() => onStar(file)}
          onTrash={(pointer) => void onTrash(file, true, pointer)}
          onMakeTemplate={() => onMakeTemplate(file)}
          onRename={() => setRenaming(file.deck)}
        />
      ),
    }
  }
  return (
    <FilesWall
      files={files.map(onWall)}
      query={query}
      narrow={mobile}
      empty={empty}
      renaming={renaming}
      onRenaming={setRenaming}
      onRename={
        mobile
          ? undefined
          : (id, name) => {
              const file = fileOf(id)
              if (file !== undefined) onRename(file, name)
            }
      }
      readName={(id, text) => readName(text, fileOf(id))}
      onDrop={drop}
    />
  )
}
