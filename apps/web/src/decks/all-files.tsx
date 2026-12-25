import { readDeckName } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { deckTime } from "@/copy/deck-time-copy"
import { editorFileCopy } from "@/copy/editor-copy"
import { homeCopy } from "@/copy/home-copy"
import { setOf, sizesOf } from "@/copy/sizes-copy"
import { nameTooLongOf, productCopy } from "@/copy/product-copy"
import { deckPath, matchIn, productOf, shapeOf, type ListedDeck, type marker } from "@/decks/deck-listing"
import { DeckActions } from "@/decks/deck-menu"
import { BoxedThumbnail } from "@/decks/deck-thumbnail"
import { FilesWall, type WallFile } from "@/decks/files-wall/files-wall"
import { ProductMark } from "@/decks/product-mark"
import { fileSets, type FileSet } from "@/decks/file-sets"
import { sizesAddressOf } from "@/lib/slide-address"
import { cn } from "@/lib/class-names"

type File = ListedDeck & { readonly doom: { readonly rev: number } }

type Stack<Listed> = { readonly file: Listed; readonly files: readonly Listed[] }

const alone = <Listed,>(file: Listed): Stack<Listed> => ({ file, files: [file] })
const stacked = <Listed extends File>({ first, files }: FileSet<Listed>): Stack<Listed>[] => {
  const file = first ?? files[0]
  return file === undefined ? [] : [{ file, files }]
}
const namedAs = <Listed extends File>({ file, files }: Stack<Listed>): Listed =>
  files.length === 1 ? file : { ...file, name: setOf(file.name, files.length) }
const newest = (files: readonly File[]) =>
  files.reduce((latest, { edited }) => (Date.parse(edited) > Date.parse(latest) ? edited : latest), "1970-01-01")

function sheetsOf<Listed extends File>({ file, files }: Stack<Listed>): readonly Listed[] {
  const others = files
    .filter((other) => other !== file && shapeOf(other) > 0.4 && shapeOf(other) < 2.5)
    .toSorted((one, other) => shapeOf(one) - shapeOf(other))
  const shown = [others.at(-1), others[0], others[Math.floor(others.length / 2)]]
  const sheets = new Set(shown.filter((each) => each !== undefined))
  return sheets.size > 0 ? [...sheets] : files.filter((other) => other !== file).slice(0, 1)
}

function previewOf(file: File): WallFile["preview"] {
  return (box) => <BoxedThumbnail deck={file.deck} rev={file.doom.rev} name={file.name} {...box} />
}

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
  trash,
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
  readonly trash: readonly ListedDeck[]
  readonly query: string
  readonly mobile: boolean
  readonly now: () => number
  readonly mark: ReturnType<typeof marker>
  readonly empty: ReactNode
  readonly onStar: (file: Listed) => void
  readonly onTrash: (files: readonly Listed[], shown: Listed, focuses: boolean, pointer?: boolean) => Promise<void>
  readonly onMakeTemplate: (file: Listed) => void
  readonly onRename: (file: Listed, name: string) => void
}) {
  const [renaming, setRenaming] = useState<string>()
  const sets = mobile || query.trim() !== "" ? files.map(alone) : fileSets(files, trash).flatMap(stacked)
  const fileOf = (id: string) => files.find(({ deck }) => deck === id)
  function drop(id: string, to: "trash" | "starred") {
    const set = sets.find(({ file }) => file.deck === id)
    if (set === undefined) return undefined
    const { file } = set
    if (to === "trash") return onTrash(set.files, namedAs(set), false)
    if (file.starred !== true) onStar(file)
    return undefined
  }
  function onWall(set: Stack<Listed>): WallFile {
    const { file, files: held } = set
    const several = held.length > 1
    const time = deckTime(newest(held), now())
    const made = mark(file)
    const starred = file.starred === true
    return {
      deck: file.deck,
      name: file.name,
      found: matchIn(file.name, query),
      edited: several
        ? { long: sizesOf(held.length, time.card), short: sizesOf(held.length) }
        : { long: time.card, short: time.short },
      href: several ? sizesAddressOf(file.deck) : deckPath(file),
      ratio: shapeOf(file),
      starred,
      mark: made && ((id) => <ProductMark id={id} product={made} />),
      preview: previewOf(file),
      under: several
        ? sheetsOf(set).map((sheet) => ({ deck: sheet.deck, ratio: shapeOf(sheet), preview: previewOf(sheet) }))
        : undefined,
      actions: mobile ? undefined : (
        <DeckActions
          name={namedAs(set).name}
          starred={starred}
          onStar={() => onStar(file)}
          onTrash={(pointer) => void onTrash(held, namedAs(set), true, pointer)}
          onMakeTemplate={() => onMakeTemplate(file)}
          onRename={() => setRenaming(file.deck)}
        />
      ),
    }
  }
  return (
    <FilesWall
      files={sets.map(onWall)}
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
