import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import { useShownPicture } from "../deck-session/index"
import type { Material } from "./film-photos"
import { picturesIn, shownAsset } from "./film-tray"
import type { FilmRead } from "@/film-read/read-film"
import type { FilmPhotos } from "./use-film-photos"

const words = filmCopy.start
const picture = "h-40 w-auto max-w-72 object-contain"

function Kept({ deck, material }: { readonly deck: string; readonly material: Material }) {
  const shown = useShownPicture(deck, shownAsset(material))
  return (
    <li className="flex h-40 items-center">
      {shown === null ? null : (
        <img
          src={shown.url}
          alt={material.name}
          draggable={false}
          className={cn(picture, shown.alpha ? "drop-shadow-[0_18px_24px_var(--black-20)]" : "rounded-xl")}
        />
      )}
    </li>
  )
}

export function FilmStart({
  deck,
  wide,
  photos,
  working,
  closed,
  onStop,
}: {
  readonly deck: string
  readonly wide: FilmRead["wide"]
  readonly photos: FilmPhotos
  readonly working: boolean
  readonly closed: boolean
  readonly onStop: (key: number) => void
}) {
  const kept = picturesIn(wide)
  return (
    <div data-film-start className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-20">
      <div className="my-auto flex w-full max-w-180 flex-col items-center gap-8 text-center">
        {kept.length + photos.coming.length === 0 ? null : (
          <ul aria-label={words.photos} className="flex flex-wrap items-center justify-center gap-8">
            {kept.map(([id, material]) => (
              <Kept key={id} deck={deck} material={material} />
            ))}
            {photos.coming.map(({ key, name, url, cutting }) => (
              <li key={key} data-film-coming className="relative flex h-40 items-center">
                <img src={url} alt={name} draggable={false} className={cn(picture, "rounded-xl opacity-50")} />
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
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2">
          <h1 className="text-[length:var(--type-title)] leading-tight font-medium text-balance text-foreground">
            {working ? words.working : words.none}
          </h1>
          <p className="text-[length:var(--type-body)] text-pretty text-muted-foreground">
            {working ? words.lands : closed ? words.connect : words.ask}
          </p>
        </div>
      </div>
    </div>
  )
}
