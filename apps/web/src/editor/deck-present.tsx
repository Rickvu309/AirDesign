import type * as doom from "@airdesign/doom"
import { morphPairs } from "@/present/morph-pairs"
import { PresentLayer } from "@/present/present-layer"
import { showsOf } from "@/present/slide-arrival"
import { usePresent } from "@/present/use-present"
import { followLink, linkAt } from "./present-links"
import { Thumb } from "./thumb"
import { notesOf } from "./notes"

export function useDeckPresent(
  view: doom.Doom,
  slides: readonly doom.NodeId[],
  current: number,
  onLand: (at: number) => void,
) {
  return usePresent({
    count: slides.length,
    current,
    shows: () => showsOf(view, slides),
    morphOf: (from, to) => morphPairs(view, slides[from], slides[to]),
    onLand,
  })
}

export function DeckPresentLayer({
  present,
  title,
  view,
  slides,
  size,
  assetUrl,
}: {
  readonly present: ReturnType<typeof usePresent>
  readonly title: string
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
  readonly size: { readonly w: number; readonly h: number }
  readonly assetUrl: (asset: string) => string | undefined
}) {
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
      onFollow={(point) => {
        const link = linkAt(view, point)
        return link !== undefined && followLink(link, slides, present.go)
      }}
      notesOf={(index) => {
        const shown = slides[index]
        return shown === undefined ? "" : notesOf(view, shown)
      }}
    />
  )
}
