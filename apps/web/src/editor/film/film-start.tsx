import { X } from "lucide-react"
import { type ReactNode, useState } from "react"
import type { AiraNow } from "@/aira/aira-remote"
import { Button } from "@/components/ui/button"
import { Dots } from "@/components/ui/dots"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import { useShownPicture } from "../deck-session/index"
import type { Material } from "./film-photos"
import { picturesIn, shownAsset } from "./film-tray"
import type { FilmRead } from "@/film-read/read-film"
import { useSitePicture } from "./use-site-picture"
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
      style={{ flex: `${String(ratio)} 1 0`, aspectRatio: ratio }}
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
  talk,
  working,
  small = false,
  onStop,
}: {
  readonly deck: string
  readonly wide: FilmRead["wide"]
  readonly photos: Pick<FilmPhotos, "coming" | "recorded">
  readonly talk: AiraNow | null
  readonly working: boolean
  readonly small?: boolean
  readonly onStop: (key: number) => void
}) {
  const own = [
    ...picturesIn(wide).map(([id, material]) => <Kept key={id} deck={deck} material={material} />),
    ...photos.recorded
      .filter(({ file }) =>
        talk?.files?.some(({ name, bytes }) => file.name.trim().startsWith(name) && bytes === file.size),
      )
      .map(({ key, name, url }) => <Large key={key} url={url} name={name} />),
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
  const page = useSitePicture(own.length > 0 ? undefined : talk?.site)
  const shown = own.length > 0 || page === undefined ? own : [<Large key={page.url} url={page.url} name={page.name} />]
  const rows = rowsOf(shown)
  const filled = (small || rows.length > 1) && "flex-1"
  return (
    <div
      data-film-start
      className={cn(
        "flex min-h-0 flex-1 flex-col items-center justify-center",
        small ? "h-full gap-4 pt-1 pb-2" : "gap-8 px-10 pt-20 pb-10",
      )}
    >
      {shown.length === 0 ? null : (
        <div
          role="group"
          aria-label={words.photos}
          className={cn("flex min-h-0 w-full flex-col", small ? "gap-3" : "gap-6", filled)}
        >
          {rows.map((row, at) => (
            <ul key={at} className={cn("flex min-h-0 justify-center", small ? "gap-3" : "gap-6", filled)}>
              {row}
            </ul>
          ))}
        </div>
      )}
      <div role="status" className={cn("flex shrink-0 flex-col items-center text-center", small ? "gap-1" : "gap-2")}>
        {working && !small && talk?.answering !== true ? (
          <span className="mb-3">
            <Dots size={31} />
          </span>
        ) : null}
        <h1
          className={cn(
            "leading-tight font-medium text-balance text-foreground",
            !small && "text-[length:var(--type-title)]",
          )}
        >
          {working ? words.working : words.none}
        </h1>
        <p className={cn("text-pretty text-muted-foreground", small ? "text-sm" : "text-[length:var(--type-body)]")}>
          {working ? words.lands : talk?.closed === true ? words.connect : words.ask}
        </p>
      </div>
    </div>
  )
}
