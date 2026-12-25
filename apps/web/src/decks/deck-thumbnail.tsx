import { Filmstrip } from "@airdesign/render"
import { memo, useEffect, useState } from "react"
import { DeckInitial } from "@/decks/deck-card"
import { fittedSlide, usePreviewBox, type Size } from "@/decks/deck-preview"
import { deckThumbnail, thumbnailWidth, type Thumbnail } from "@/decks/thumbnail-paint"
import { mendPhotos, photoRoom } from "@/decks/thumbnail-photos"
import { hairlineShadow } from "@/components/ui/shadows"
import { cn } from "@/lib/class-names"

const initialAfterMilliseconds = 4000

function ThumbnailPaint({
  deck,
  rev,
  name,
  box,
  inset,
}: {
  deck: string
  rev: number
  name: string
  box: Size
  inset: number
}) {
  const [thumbnail, setThumbnail] = useState<Thumbnail | null | undefined>(undefined)
  const [late, setLate] = useState(false)
  const room = photoRoom(box.width - inset * 2, box.height - inset * 2, window.devicePixelRatio)
  useEffect(() => {
    let live = true
    let unmend: (() => void) | undefined
    const initial = setTimeout(() => setLate(true), initialAfterMilliseconds)
    void deckThumbnail(deck, rev, room).then((painted) => {
      clearTimeout(initial)
      if (!live) return
      setThumbnail(painted)
      if (painted !== null) unmend = mendPhotos(painted, setThumbnail)
    })
    return () => {
      live = false
      clearTimeout(initial)
      unmend?.()
    }
  }, [deck, rev, room])
  if (thumbnail === undefined && !late) return null
  if (thumbnail === undefined || thumbnail === null) return <DeckInitial name={name} />
  const { width, height } = fittedSlide(box, thumbnail.size, inset)
  return (
    <div
      data-deck-thumbnail=""
      className={cn("shrink-0 overflow-hidden rounded-xs", hairlineShadow)}
      style={{ width, height }}
    >
      <div
        style={{ width: thumbnailWidth, transform: `scale(${String(width / thumbnailWidth)})`, transformOrigin: "0 0" }}
        dangerouslySetInnerHTML={{ __html: thumbnail.markup }}
      />
    </div>
  )
}

type ThumbnailProps = { readonly deck: string; readonly rev: number; readonly name: string }

export const BoxedThumbnail = memo(function BoxedThumbnail({ deck, rev, name, width, height }: ThumbnailProps & Size) {
  return (
    <div data-deck-preview className="size-full">
      <Filmstrip
        width={width}
        height={height}
        className="flex items-center justify-center"
        paint={() => <ThumbnailPaint deck={deck} rev={rev} name={name} box={{ width, height }} inset={0} />}
      />
    </div>
  )
})

export function DeckThumbnail({
  deck,
  rev,
  name,
  inset = 16,
}: ThumbnailProps & { readonly inset?: number | undefined }) {
  const { frame, box } = usePreviewBox()
  return (
    <div ref={frame} data-deck-preview className="size-full">
      {box !== null && box.width > 0 && (
        <Filmstrip
          width={box.width}
          height={box.height}
          className="flex items-center justify-center"
          paint={() => <ThumbnailPaint deck={deck} rev={rev} name={name} box={box} inset={inset} />}
        />
      )}
    </div>
  )
}
