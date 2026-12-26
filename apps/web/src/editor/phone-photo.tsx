import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { useDoomSlide } from "@airdesign/render"
import { useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { geometryOf } from "@/editing/slide-geometry"
import type { AssetUrls } from "@/editing/use-asset-urls"
import { liveWrites, PhotoBar, photoOn, usePhotoShown, useStillPhotos } from "./photo-edit/index"

const author: doom.Author = { kind: "person", id: "preview" }
const none: ReturnType<typeof photosOn> = []
const nobody: readonly doom.NodeId[] = []

const photosOn = (view: doom.Doom, slide: doom.NodeId) =>
  doom.descendantsOf(view, slide).flatMap(({ id }) => photoOn(view, [id]) ?? [])

export function usePhonePhoto(
  client: DoomDeck,
  view: doom.Doom,
  slide: doom.NodeId | undefined,
  assetUrl: AssetUrls["assetUrl"],
) {
  const [picked, setPicked] = useState(nobody)
  const preview = usePhotoShown(client)
  const shown = useMemo(() => {
    const writes = liveWrites(view, preview)
    return writes.length === 0 ? view : doom.viewOf(view, [{ once: "photo-preview", author, writes }])
  }, [view, preview])
  const viewing = client.role() === "can-view"
  const photos = useMemo(() => (slide === undefined || viewing ? none : photosOn(view, slide)), [view, slide, viewing])
  const still = useStillPhotos(client.deck, photos, (asset) => assetUrl(asset) !== undefined)
  const slideBox = useRef<HTMLDivElement>(null)
  const [node] = picked
  const here = node !== undefined && doom.isLive(view.nodes.get(node)) && doom.slideOf(view, node) === slide
  return {
    shown,
    slideBox,
    picked: here && !viewing ? picked : nobody,
    onPick: setPicked,
    pickFrom: (chain: readonly doom.NodeId[]) => chain.findLast((id) => still.get(id) === true) ?? null,
    still,
  }
}

export function PhonePhoto({
  client,
  view,
  slide,
  photo,
  assets,
}: {
  readonly client: DoomDeck
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly photo: ReturnType<typeof usePhonePhoto>
  readonly assets: AssetUrls
}) {
  const painted = useDoomSlide(view, slide)
  const geometry = useMemo(() => geometryOf(painted.nodes ?? []), [painted.nodes])
  const photos = [...geometry.byId.keys()].filter((id) => photo.still.get(id) === true)
  return (
    <>
      {photos.map((id, at) => (
        <Button
          key={id}
          type="button"
          variant="secondary"
          className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:z-20"
          aria-pressed={photo.picked.includes(id)}
          onClick={() => photo.onPick(photo.picked.includes(id) ? nobody : [id])}
        >
          {deckViewCopy.editPhoto(at + 1, doom.propOf(view.nodes.get(id), "name"))}
        </Button>
      ))}
      <PhotoBar
        client={client}
        view={view}
        slide={slide}
        geometry={geometry}
        selected={photo.picked}
        slideBox={photo.slideBox}
        assetUrl={assets.assetUrl}
        keepUrl={assets.keepUrl}
        quiet={false}
      />
    </>
  )
}
