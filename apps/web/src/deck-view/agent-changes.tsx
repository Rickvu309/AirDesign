import * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { slideNotesCopy } from "@/copy/slide-notes-copy"
import { assetsIn, useAssetUrls, type AssetSource } from "@/editing/use-asset-urls"
import { composing } from "@/lib/composing"
import type { SlideNote } from "./note-message"
import type { Review } from "./slide-notes"
import { useSlideArrival } from "./use-slide-arrival"

const lookOf = (view: doom.Doom, id: doom.NodeId) => ({
  ...view.nodes.get(id),
  rev: undefined,
  name: undefined,
  hand: undefined,
})

function sameLayer(was: doom.Doom, now: doom.Doom, id: doom.NodeId): boolean {
  const children = was.children.get(id) ?? []
  return (
    doom.sameValue(lookOf(was, id), lookOf(now, id)) &&
    doom.sameValue(children, now.children.get(id) ?? []) &&
    children.every((child) => sameLayer(was, now, child))
  )
}

export const changed = ({ sent, layers }: SlideNote, view: doom.Doom) =>
  sent !== null && !layers.every((id) => sameLayer(sent, view, id))

export function AgentMarks({
  view,
  slide,
  layers,
  review: { reviewed, setReviewed },
  caught,
  choose,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly layers: readonly doom.NodeId[]
  readonly review: Review
  readonly caught: () => doom.Rev
  readonly choose: (index: number) => void
}) {
  const glow = useRef<HTMLDivElement>(null)
  const [marked, setMarked] = useState(view)
  useSlideArrival(glow, marked, caught)
  const follow = useEffectEvent(() => {
    const slides = doom.slidesOf(view).map(({ id }) => id)
    const fresh = reviewed.notes.filter((note) => changed(note, view) && !changed(note, marked))
    const next = slides.findIndex((id) => fresh.some((note) => note.slide === id))
    const here = reviewed.follows === slide
    const elsewhere = reviewed.notes.some((note) => note.id === reviewed.open?.id && note.slide !== slide)
    if (elsewhere) setReviewed((was) => ({ ...was, open: null }))
    if (!here && reviewed.follows !== null) setReviewed((was) => ({ ...was, follows: null }))
    const following = here && reviewed.last === "sent" && reviewed.open === null && layers.length === 0
    if (!following || next < 0 || fresh.some((note) => note.slide === slide)) return setMarked(view)
    setReviewed((was) => ({ ...was, follows: slides[next]! }))
    choose(next)
  })
  useEffect(() => follow(), [view, slide])
  return <div ref={glow} aria-hidden="true" data-slide-glow className="pointer-events-none absolute inset-0" />
}

export function Before({
  deck,
  before,
  slide,
  width,
  assetUrl,
  source,
}: {
  readonly deck: string
  readonly before: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly assetUrl: (name: string) => string | undefined
  readonly source: AssetSource | undefined
}) {
  const gone = useMemo(() => {
    const at = before.nodes.get(slide)
    const nodes = [...(at === undefined ? [] : [at]), ...doom.descendantsOf(before, slide)]
    return { ...before, nodes: new Map(nodes.map((node) => [node.id, node])) }
  }, [before, slide])
  const kept = assetsIn(gone).every((asset) => assetUrl(asset) !== undefined)
  const own = useAssetUrls(deck, kept ? doom.emptyDoom : gone, source)
  return (
    <div inert aria-hidden="true" className="deck-view-before">
      <DoomSlide doom={before} slide={slide} width={width} assetUrl={(name) => assetUrl(name) ?? own.assetUrl(name)} />
      <span>{slideNotesCopy.before}</span>
    </div>
  )
}

export function HoldBefore({ onHold }: { readonly onHold: (held: boolean) => void }) {
  useEffect(() => () => onHold(false), [onHold])
  const release = () => onHold(false)
  return (
    <span className="deck-view-hold">
      <Button
        variant="ghost"
        size="sm"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          onHold(true)
        }}
        onLostPointerCapture={release}
        onKeyDown={(event) => {
          if (composing(event)) return
          if (event.key === " " || event.key === "Enter") onHold(true)
        }}
        onKeyUp={release}
        onBlur={release}
        onContextMenu={(event) => event.preventDefault()}
      >
        {slideNotesCopy.seeBefore}
      </Button>
    </span>
  )
}
