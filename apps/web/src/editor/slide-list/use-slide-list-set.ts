import { limits } from "@airdesign/doom"
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react"
import { slideListCopy } from "@/copy/slide-list-copy"
import { droppedAt, slideMoveMessage } from "./slide-drop"
import { pickedSlides, type GridPick } from "./grid-selection"
import { heldOf, livePick, pressedPick, setStepOf, turnedPick, type SetStep, type SlidePress } from "./slide-list-pick"
import type { SlideKey } from "./slide-keys"
import type { SlideMenuSet } from "./slide-menu"
import { setMoveAt, slideSetAction } from "./slide-set-actions"
import type { SlideStrip } from "./slide-sidebar"
import { useOpenProduct } from "@/lib/open-product"

export function useSlideListSet(
  strip: SlideStrip,
  {
    following,
    list,
    announce,
  }: {
    following: RefObject<boolean>
    list: RefObject<HTMLElement | null>
    announce: (text: string) => void
  },
) {
  const product = useOpenProduct()
  const [picked, setPicked] = useState<GridPick>(null)
  const ids = strip.slideIds
  const live = livePick(picked, strip.current, ids)
  const held = pickedSlides(live, ids, strip.current)
  const heldKey = held.join(",")
  const onSelection = strip.onSelection
  useLayoutEffect(() => {
    onSelection?.(heldKey.split(",").map(Number))
  }, [onSelection, heldKey])
  const step = useRef<SetStep | null>(null)
  useLayoutEffect(() => {
    if (step.current === null) return
    const turn = turnedPick(step.current, ids)
    step.current = turn.step
    const turned = turn.at
    if (turned === null) return
    setPicked(turned.pick)
    const at = turned.current === undefined ? -1 : ids.findIndex((id) => id === turned.current)
    if (at === -1) return
    if (list.current?.contains(document.activeElement) === true) following.current = true
    strip.onSelect(at)
  })
  const press = (index: number, how: SlidePress) => {
    step.current = null
    const next = pressedPick(live, ids, index, strip.current, how)
    setPicked(next.pick)
    if (next.pick !== null && how !== "menu") announce(slideListCopy[product].selected(next.pick.slides.size))
    strip.onSelect(next.current)
  }
  const moveSlides = (moved: readonly number[], at: number) => {
    step.current = null
    const first = droppedAt(strip.count, moved, at)
    if (first === null || strip.onMoveMany === undefined) return
    following.current = true
    strip.onMoveMany(moved, at)
    setPicked(moved.length > 1 ? heldOf(moved, ids) : null)
    announce(slideMoveMessage(product, moved, at))
  }
  const actOnSet = slideSetAction(product, strip, held, {
    follow: () => {
      following.current = true
    },
    pick: (slides, order) => {
      const [anchor] = slides
      const made = anchor === undefined ? null : { anchor, slides: new Set(slides) }
      step.current = setStepOf(ids, order, { pick: live, current: ids[strip.current] }, { pick: made, current: anchor })
      setPicked(made)
    },
    moveSlides,
    announce,
  })
  const inSet = (index: number) => live !== null && held.includes(index)
  const setChange = (index: number): ((change: SlideKey) => void) | null => (inSet(index) ? actOnSet : null)
  const picking = live !== null
  const heldSkipped = held.every((index) => strip.skipped?.[index] === true)
  const movesMany = strip.onMoveMany !== undefined
  const changesSet = strip.onChangeSet !== undefined
  const { count } = strip
  const menuSet = useMemo((): SlideMenuSet | undefined => {
    if (!picking) return undefined
    const set = heldKey.split(",").map(Number)
    return {
      size: set.length,
      skipped: heldSkipped,
      allowed: (change) => {
        if (change === "up" || change === "down") return movesMany && setMoveAt(set, count, change) !== null
        if (!changesSet) return false
        return change === "remove" ? set.length < count : set.length + count <= limits.slides
      },
    }
  }, [picking, heldKey, heldSkipped, movesMany, changesSet, count])
  const drop = () => setPicked(null)
  return { held, press, moveSlides, inSet, setChange, menuSet, drop }
}
