import type * as doom from "@airdesign/doom"
import { useViewWhile, type LiveView } from "@/lib/doom-slice"
import { morphPairs } from "@airdesign/render/morph-pairs"
import { PresentLayer } from "@/present/present-layer"
import { showsOf } from "@/present/slide-arrival"
import { usePresent } from "@/present/use-present"
import { followLink, linkAt } from "./present-links"
import { Thumb } from "../deck-session/index"
import { notesOf } from "../deck-session/index"

export function useDeckPresent(
  client: LiveView,
  slides: readonly doom.NodeId[],
  current: number,
  onLand: (at: number) => void,
  kept = false,
) {
  return usePresent({
    kept,
    count: slides.length,
    current,
    shows: () => showsOf(client.view(), slides),
    morphOf: (from, to) => morphPairs(client.view(), slides[from], slides[to]),
    onLand,
  })
}

export function DeckPresentLayer({
  present,
  title,
  client,
  slides,
  size,
  assetUrl,
}: {
  readonly present: ReturnType<typeof usePresent>
  readonly title: string
  readonly client: LiveView
  readonly slides: readonly doom.NodeId[]
  readonly size: { readonly w: number; readonly h: number }
  readonly assetUrl: (asset: string) => string | undefined
}) {
  const view = useViewWhile(client, present.show !== null)
  return (
    <PresentLayer
      present={present}
      title={title}
      count={slides.length}
      size={{ width: size.w, height: size.h }}
      paint={(index, width) => {
        const shown = slides[index]
        return shown === undefined ? null : <Thumb view={view} slide={shown} width={width} assetUrl={assetUrl} />
      }}
      onFollow={({ x, y, show }) => {
        const link = linkAt(view, { x, y, slide: show.querySelector("[data-present-slide]") })
        return link !== undefined && followLink(link, slides, present.go)
      }}
      shownOf={(index) => {
        const shown = slides[index]
        return shown === undefined ? undefined : { view, slide: shown }
      }}
      notesOf={(index) => {
        const shown = slides[index]
        return shown === undefined ? "" : notesOf(view, shown)
      }}
    />
  )
}
