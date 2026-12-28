import { X } from "lucide-react"
import { type ReactNode, useState } from "react"
import { Button } from "@/components/ui/button"
import { Tiles } from "@/components/ui/tiles"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import type { AiraNow } from "@/aira/aira-remote"
import { useShownPicture } from "../deck-session/index"
import type { Material } from "./film-photos"
import { picturesIn, shownAsset } from "./film-tray"
import type { FilmRead } from "@/film-read/read-film"
import type { FilmPhotos } from "./use-film-photos"

const words = filmCopy.start
const inRow = 4

const rowsOf = <Item,>(items: readonly Item[]): readonly (readonly Item[])[] =>
  Array.from({ length: Math.ceil(items.length / inRow) }, (_, row) => items.slice(row * inRow, (row + 1) * inRow))

function Large({
  url,
  name,
  lifted,
  coming,
  children,
}: {
  readonly url: string | undefined
  readonly name: string
  readonly lifted?: boolean
  readonly coming?: boolean
  readonly children?: ReactNode
}) {
  const [ratio, setRatio] = useState(1)
  return (
    <li
      className="relative flex min-w-0 items-center justify-center"
      style={{ flex: `${String(ratio)} 1 0` }}
      {...(coming ? { "data-film-coming": "" } : {})}
    >
      {url === undefined ? null : (
        <img
          src={url}
          alt={name}
          draggable={false}
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setRatio(naturalWidth / naturalHeight || 1)}
          className={cn(
            "max-h-full max-w-full object-contain",
            lifted ? "drop-shadow-[0_18px_24px_var(--black-20)]" : "rounded-xl shadow-[0_12px_40px_var(--black-8)]",
            coming && "opacity-50",
          )}
        />
      )}
      {children}
    </li>
  )
}

function Kept({ deck, material }: { readonly deck: string; readonly material: Material }) {
  const shown = useShownPicture(deck, shownAsset(material))
  return <Large url={shown?.url} name={material.name} lifted={shown?.alpha === true} />
}

export function FilmStart({
  deck,
  wide,
  photos,
  working,
  talk,
  onStop,
}: {
  readonly deck: string
  readonly wide: FilmRead["wide"]
  readonly photos: FilmPhotos
  readonly working: boolean
  readonly talk: AiraNow | null
  readonly onStop: (key: number) => void
}) {
  const shown = [
    ...picturesIn(wide).map(([id, material]) => <Kept key={id} deck={deck} material={material} />),
    ...photos.coming.map(({ key, name, url, cutting }) => (
      <Large key={key} url={url} name={name} coming>
        <span className="absolute bottom-2 left-2 rounded-md bg-white px-1.5 py-1 text-[length:var(--type-badge)] leading-none text-foreground">
          {cutting ? filmCopy.photos.cutting : filmCopy.photos.sending}
        </span>
        <span className="absolute top-2 right-2 rounded-md bg-white">
          <Button
            type="button"
            variant="ghost-line"
            size="icon-xs"
            aria-label={filmCopy.photos.stop(name)}
            onClick={() => onStop(key)}
          >
            <X aria-hidden="true" />
          </Button>
        </span>
      </Large>
    )),
  ]
  return (
    <div data-film-start className="flex min-h-0 flex-1 flex-col items-center justify-center gap-8 px-10 pt-20 pb-10">
      {shown.length === 0 ? null : (
        <div role="group" aria-label={words.photos} className="flex min-h-0 w-full flex-1 flex-col gap-6">
          {rowsOf(shown).map((row, at) => (
            <ul key={at} className="flex min-h-0 flex-1 justify-center gap-6">
              {row}
            </ul>
          ))}
        </div>
      )}
      <div className="flex shrink-0 flex-col items-center gap-2 text-center">
        {working && talk?.answering !== true ? (
          <span className="mb-3">
            <Tiles size={31} />
          </span>
        ) : null}
        <h1 className="text-[length:var(--type-title)] leading-tight font-medium text-balance text-foreground">
          {working ? words.working : words.none}
        </h1>
        <p className="text-[length:var(--type-body)] text-pretty text-muted-foreground">
          {working ? words.lands : talk?.closed === true ? words.connect : words.ask}
        </p>
      </div>
    </div>
  )
}
