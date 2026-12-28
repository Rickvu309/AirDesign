import type * as doom from "@airdesign/doom"
import { ImagePlus, X } from "lucide-react"
import { useRef } from "react"
import { Button } from "@/components/ui/button"
import { floatShadow } from "@/components/ui/shadows"
import { Skeleton } from "@/components/ui/skeleton"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import { useShownPicture } from "../deck-session/index"
import { isWhole, type Material, photosOf } from "./film-photos"
import type { PhotoCut } from "@/film-read/read-film"
import type { ComingPhoto, FilmPhotos } from "./use-film-photos"

const words = filmCopy.photos
const tile = "h-14.5 w-18"

function Named({ children }: { readonly children: string }) {
  return (
    <span
      aria-hidden="true"
      className="max-w-18 truncate px-0.5 text-[length:var(--type-badge)] leading-none text-foreground"
    >
      {children}
    </span>
  )
}

function Photo({
  deck,
  material: { name, from, made },
  used,
  cutting,
  onUse,
}: {
  readonly deck: string
  readonly material: Material
  readonly used: boolean
  readonly cutting: boolean
  readonly onUse: () => void
}) {
  const shown = useShownPicture(deck, made?.cut ?? ("media" in from ? from.media : undefined))
  return (
    <li className="flex shrink-0 flex-col gap-1.5">
      <Button
        type="button"
        variant="photo-choice"
        size="bare"
        aria-label={words.use(name)}
        aria-pressed={used}
        aria-busy={cutting}
        onClick={onUse}
      >
        <span className={cn("flex items-center justify-center bg-muted", tile)}>
          {shown === null ? null : (
            <img
              src={shown.url}
              alt=""
              draggable={false}
              className={cn("size-full", shown.alpha ? "object-contain p-1" : "object-cover")}
            />
          )}
        </span>
      </Button>
      <Named>{cutting ? words.cutting : name}</Named>
    </li>
  )
}

function Coming({
  photo: { name, url, cutting },
  onStop,
}: {
  readonly photo: ComingPhoto
  readonly onStop: () => void
}) {
  return (
    <li className="relative flex shrink-0 flex-col gap-1.5" data-film-coming>
      <span className={cn("relative overflow-hidden rounded-md", tile)}>
        <img src={url} alt="" draggable={false} className="size-full object-cover" />
        <span className="absolute inset-0 opacity-60">
          <Skeleton className="size-full" />
        </span>
      </span>
      <span className="px-0.5 text-[length:var(--type-badge)] leading-none text-quiet">
        {cutting ? words.cutting : words.sending}
      </span>
      <span className="absolute top-0.5 right-0.5 rounded-md bg-white">
        <Button type="button" variant="ghost-line" size="icon-xs" aria-label={words.stop(name)} onClick={onStop}>
          <X aria-hidden="true" />
        </Button>
      </span>
    </li>
  )
}

export function PhotoRow({
  id,
  deck,
  cut,
  wide,
  photos,
}: {
  readonly id: string
  readonly deck: string
  readonly cut: PhotoCut
  readonly wide: doom.Props["film"] | undefined
  readonly photos: FilmPhotos
}) {
  const picker = useRef<HTMLInputElement>(null)
  const adder = useRef<HTMLButtonElement>(null)
  const lead = cut.kept.actors[0]?.cast
  return (
    <ul
      id={id}
      aria-label={words.title}
      data-film-ideas="photos"
      className={cn("pointer-events-auto flex max-w-full gap-2 overflow-x-auto rounded-xl bg-white p-2.5", floatShadow)}
    >
      <li className="flex shrink-0 flex-col gap-1.5">
        <Button ref={adder} type="button" variant="photo-choice" size="bare" onClick={() => picker.current?.click()}>
          <span className={cn("flex items-center justify-center bg-muted text-quiet", tile)}>
            <ImagePlus aria-hidden="true" className="size-5" />
          </span>
          <span className="sr-only">{words.add}</span>
        </Button>
        <Named>{words.add}</Named>
        <input
          ref={picker}
          type="file"
          hidden
          multiple
          accept="image/*"
          aria-label={words.add}
          onChange={(event) => {
            photos.add([...(event.currentTarget.files ?? [])], cut.slide)
            event.currentTarget.value = ""
          }}
        />
      </li>
      {photos.coming.map((photo) => (
        <Coming
          key={photo.key}
          photo={photo}
          onStop={() => {
            adder.current?.focus()
            photos.stop(photo.key)
          }}
        />
      ))}
      {photosOf(wide).map(([name, material]) => (
        <Photo
          key={name}
          deck={deck}
          material={material}
          used={name === lead}
          cutting={photos.cutting.has(name)}
          onUse={() => photos.use(cut, name)}
        />
      ))}
    </ul>
  )
}

export function PhotoTools({
  cuts,
  lead,
  photos,
  onUsed,
}: {
  readonly cuts: readonly PhotoCut[]
  readonly lead: { readonly id: string; readonly material: Material }
  readonly photos: FilmPhotos
  readonly onUsed: () => void
}) {
  const press = (act: (id: string) => void) => () => {
    onUsed()
    act(lead.id)
  }
  return (
    <>
      {isWhole(lead.material) && !photos.cutting.has(lead.id) ? (
        <Button type="button" variant="film-tool" size="dense" onClick={press(photos.lift)}>
          {words.cutOut}
        </Button>
      ) : null}
      {cuts.every(({ kept }) => kept.actors[0]?.cast === lead.id) ? null : (
        <Button type="button" variant="film-tool" size="dense" onClick={press(photos.useEverywhere)}>
          {words.everywhere}
        </Button>
      )}
    </>
  )
}
