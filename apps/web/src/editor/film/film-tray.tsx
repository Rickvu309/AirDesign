import * as doom from "@airdesign/doom"
import { X } from "lucide-react"
import type { ReactNode } from "react"
import type { AiraPhotos } from "@/aira/aira-remote"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import { useShownPicture } from "../deck-session/index"
import type { Material } from "./film-photos"
import type { FilmRead } from "@/film-read/read-film"
import type { FilmPhotos } from "./use-film-photos"

const words = filmCopy.start

export const picturesIn = (wide: FilmRead["wide"]) =>
  doom.materialsOf(wide).filter(([, { made, from }]) => made?.cut !== undefined || "media" in from)

export const shownAsset = ({ made, from }: Material) => made?.cut ?? ("media" in from ? from.media : undefined)

function Thumb({
  url,
  name,
  coming,
  onRemove,
  children,
}: {
  readonly url: string | undefined
  readonly name: string
  readonly coming?: boolean
  readonly onRemove: () => void
  readonly children?: ReactNode
}) {
  return (
    <li className="relative h-26 min-w-20" data-film-tray-picture>
      {url === undefined ? null : (
        <img
          src={url}
          alt={name}
          draggable={false}
          className={cn(
            "h-full w-auto max-w-60 min-w-20 rounded-md object-cover object-top shadow-[0_0_0_1px_var(--line)]",
            coming && "opacity-50",
          )}
        />
      )}
      {children}
      <span className="absolute top-1 right-1 rounded-md bg-white">
        <Button type="button" variant="ghost-line" size="icon-xs" aria-label={words.remove(name)} onClick={onRemove}>
          <X aria-hidden="true" />
        </Button>
      </span>
    </li>
  )
}

function Kept({
  deck,
  material,
  onRemove,
}: {
  readonly deck: string
  readonly material: Material
  readonly onRemove: () => void
}) {
  const shown = useShownPicture(deck, shownAsset(material))
  return <Thumb url={shown?.url} name={material.name} onRemove={onRemove} />
}

function FilmTray({
  deck,
  wide,
  photos,
  onRemoved,
}: {
  readonly deck: string
  readonly wide: FilmRead["wide"]
  readonly photos: FilmPhotos
  readonly onRemoved: (files: readonly File[]) => void
}) {
  const kept = picturesIn(wide)
  if (kept.length + photos.coming.length === 0) return null
  return (
    <ul aria-label={words.photos} className="flex max-w-full flex-wrap gap-1.5 px-2 pt-2">
      {kept.map(([id, material]) => (
        <Kept key={id} deck={deck} material={material} onRemove={() => onRemoved(photos.remove(id))} />
      ))}
      {photos.coming.map(({ key, name, url, file, cutting }) => (
        <Thumb
          key={key}
          url={url === "" ? undefined : url}
          name={name}
          coming
          onRemove={() => {
            photos.stop(key)
            onRemoved([file])
          }}
        >
          <span className="absolute bottom-1 left-1 rounded-md bg-white px-1.5 py-1 text-[length:var(--type-badge)] leading-none text-foreground">
            {cutting ? filmCopy.photos.cutting : filmCopy.photos.sending}
          </span>
        </Thumb>
      ))}
    </ul>
  )
}

export const broughtTo = (
  deck: string,
  wide: FilmRead["wide"],
  photos: FilmPhotos,
  take: AiraPhotos["take"],
): AiraPhotos => ({
  take,
  record: photos.record,
  coming: photos.busy,
  tray: (onRemoved) => <FilmTray deck={deck} wide={wide} photos={photos} onRemoved={onRemoved} />,
})
