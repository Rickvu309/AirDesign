import { productDefaults } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { productStarts, type SlideStart, slideStarts } from "@airdesign/taste"
import { gestureFor } from "@/lib/gestures"
import { slideNumber } from "@/lib/slide-numbering"
import { useCallback, useMemo, useRef, type KeyboardEvent } from "react"
import { editorCopy } from "@/copy/editor-copy"
import { slideListCopy } from "@/copy/slide-list-copy"
import type { SlideStrip } from "@/editor/slide-list/slide-sidebar"
import type { AssetUrls } from "@/editing/use-asset-urls"
import { TypedThumb, type TypingPreview } from "../deck-session/index"
import {
  addSlide,
  deleteSlides,
  duplicateSlides,
  moveSlideGroups,
  moveSlides,
  neighbourAfterDelete,
} from "../deck-session/index"
import { refusalText, tellRefusal } from "../deck-session/index"
import { skipSaid, skipWrites } from "../deck-session/index"
import { useDeckSize, type EditorClient } from "../deck-session/index"
import { sameIds, useDoomSlice } from "@/lib/doom-slice"
import { useLayoutPictures } from "./use-layout-pictures"
import { useOpenProduct } from "@/lib/open-product"

export type EditorStrip = Required<Omit<SlideStrip, "onSelection" | "onSkip">> & Pick<SlideStrip, "onSkip">

const layoutsOf = (view: doom.Doom) => productStarts[doom.deckProduct(view)].layouts
const isStart = (part: string): part is SlideStart => (slideStarts as readonly string[]).includes(part)

export function useSlideStrip(props: {
  readonly typing: TypingPreview
  readonly client: EditorClient
  readonly slides: readonly doom.NodeId[]
  readonly current: doom.NodeId | undefined
  readonly onCurrent: (slide: doom.NodeId) => void
  readonly measure: doom.Measure | null
  readonly thumbAt: AssetUrls["thumbAt"]
}): EditorStrip {
  const product = useOpenProduct()
  const { typing, client, slides, current, onCurrent, thumbAt } = props
  const layoutPictures = useLayoutPictures(client, current)
  const say = useRef<(text: string) => void>(() => undefined)
  const size = useDeckSize(client)
  const starts = useDoomSlice(client, layoutsOf)
  const presentable = productDefaults[product].present
  const layouts = useMemo(() => starts.map((part) => ({ part, name: editorCopy.slideStarts[part] })), [starts])
  const thumb = useCallback(
    (slide: doom.NodeId, shown: doom.Doom, width: number) => (
      <TypedThumb
        typing={typing}
        view={shown}
        slide={slide}
        width={width}
        assetUrl={thumbAt(width, doom.deckOf(shown).size)}
      />
    ),
    [typing, thumbAt],
  )
  const skippedOf = useCallback(
    (view: doom.Doom) => slides.map((id) => doom.propOf(view.nodes.get(id), "skipped") === true),
    [slides],
  )
  const skipped = useDoomSlice(client, skippedOf, sameIds)
  const index = current === undefined ? 0 : Math.max(0, slides.indexOf(current))
  const mint = () => client.mint()
  const pick = (held: readonly number[]) => held.flatMap((at) => slides[at] ?? [])
  const refused = (refusal: doom.Refusal) => tellRefusal(refusalText(client.view(), refusal))
  const landed = (writes: readonly doom.Write[], options?: Parameters<EditorClient["push"]>[1]): boolean =>
    client.push(writes, options).ok
  const remove = (removed: readonly doom.NodeId[]): "removed" | "last-slide" | "refused" => {
    const now = client.view()
    const writes = deleteSlides(now, removed)
    if (writes.length === 0) return "refused"
    const next = neighbourAfterDelete(now, removed)
    const pushed = client.push(writes)
    if (!pushed.ok) return pushed.refused.refused === "last-slide" ? "last-slide" : "refused"
    if (next !== null) onCurrent(next)
    return "removed"
  }
  const onSkip = (indices: readonly number[], skipping: boolean) => {
    const writes = skipWrites(client.view(), slides, indices, skipping)
    if (writes.length === 0) return
    const pushed = client.push(writes)
    if (!pushed.ok || "unchanged" in pushed) return
    say.current(skipSaid(skipping, indices.length, slideNumber(indices[0] ?? 0)))
  }
  return {
    count: slides.length,
    slideIds: slides,
    current: index,
    layouts,
    layoutPictures,
    say,
    size,
    live: client,
    thumb,
    onSelect: (at) => {
      const slide = slides[at]
      if (slide !== undefined) onCurrent(slide)
    },
    onAdd: (part, after, side = "same") => {
      const from = after === undefined ? current : slides[after]
      const view = client.view()
      const made = addSlide(
        view,
        from ?? null,
        mint,
        part !== undefined && isStart(part) ? part : undefined,
        props.measure ?? undefined,
        side,
      )
      if (doom.isRefusal(made)) return refused(made)
      if (!landed(made.writes, part === "chart" ? { read: view } : undefined)) return
      onCurrent(made.slide)
      const number = doom.slidesOf(client.view()).findIndex((each) => each.id === made.slide) + 1
      say.current(slideListCopy[product].added(number))
    },
    onClone: (at) => {
      const slide = slides[at]
      if (slide === undefined) return
      const made = duplicateSlides(client.view(), [slide], mint)
      if (doom.isRefusal(made)) return refused(made)
      const copy = made.slides[0]
      if (copy === undefined || !landed(made.writes)) return
      onCurrent(copy)
      say.current(slideListCopy[product].duplicated(at + 1))
    },
    onRemove: (at) => {
      const slide = slides[at]
      if (slide === undefined) return
      const removed = remove([slide])
      if (removed === "removed") say.current(slideListCopy[product].deleted(at + 1))
    },
    onMove: (from, to) => {
      const slide = slides[from]
      if (slide === undefined) return
      client.push(moveSlides(client.view(), [slide], to > from ? to + 1 : to, slides[to]))
      onCurrent(slide)
    },
    onMoveMany: (held, at) => {
      client.push(moveSlides(client.view(), pick(held), at))
    },
    onMoveGroups: (held, at, side) => {
      const writes = moveSlideGroups(client.view(), pick(held), at, side, mint)
      if (writes.length === 0 || !client.push(writes).ok) return false
      const first = pick(held)[0]
      if (side !== "keep" && first !== undefined) onCurrent(first)
      return true
    },
    skipped,
    ...(presentable ? { onSkip } : {}),
    onChangeSet: (change, held) => {
      if (change === "remove") {
        const removed = remove(pick(held))
        if (removed !== "removed") return null
        return { picked: [], order: doom.slidesOf(client.view()).map((each) => each.id) }
      }
      const made = duplicateSlides(client.view(), pick(held), mint)
      if (doom.isRefusal(made)) return null
      const copy = made.slides[0]
      if (copy === undefined || !client.push(made.writes).ok) return null
      onCurrent(copy)
      return { picked: made.slides, order: doom.slidesOf(client.view()).map((each) => each.id) }
    },
  }
}

export function addAfterKey(event: KeyboardEvent, strip: EditorStrip): void {
  if (gestureFor(event.nativeEvent, "slides") !== "slide-add") return
  const entry = (event.target as HTMLElement).closest("[data-slide-entry]")?.getAttribute("data-slide-entry")
  if (entry === null || entry === undefined) return
  event.preventDefault()
  event.stopPropagation()
  strip.onAdd(undefined, Number(entry) - 1)
}
