import { Filmstrip } from "@airdesign/render"
import { memo, useEffect, useState } from "react"
import { DeckInitial } from "@/decks/deck-card"
import { fittedSlide, usePreviewBox, type Size } from "@/decks/deck-preview"
import { deckThumbnail, thumbnailWidth, type Thumbnail } from "@/decks/thumbnail-paint"
import { hairlineShadow } from "@/components/ui/shadows"
import { cn } from "@/lib/class-names"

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
  useEffect(() => {
    let live = true
    void deckThumbnail(deck, rev).then((painted) => {
      if (live) setThumbnail(painted)
    })
    return () => {
      live = false
    }
  }, [deck, rev])
  if (thumbnail === undefined) return null
  if (thumbnail === null) return <DeckInitial name={name} />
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
