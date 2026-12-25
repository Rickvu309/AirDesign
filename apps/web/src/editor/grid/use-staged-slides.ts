import type { NodeId } from "@airdesign/doom"
import { useEffect, useState } from "react"
import type { GridCard } from "@/editing/grid-layout"
import { useLatestCallback } from "../slide-list/index"

const slidesATurn = 4

type Drawn = { readonly slides: ReadonlySet<NodeId>; readonly all: boolean }

const idsOf = (cards: readonly GridCard[]): ReadonlySet<NodeId> => new Set(cards.map((card) => card.id))

export function useStagedSlides(near: readonly GridCard[], current: number): ReadonlySet<NodeId> {
  const [held, setHeld] = useState<Drawn>({ slides: new Set(), all: true })
  const kept = near.filter((card) => held.slides.has(card.id))
  const waiting = near.filter((card) => !held.slides.has(card.id))
  const atOnce = held.all && waiting.length <= slidesATurn
  const all = atOnce || waiting.length === 0
  const same = all === held.all && kept.length === held.slides.size && (waiting.length === 0 || !atOnce)
  const drawn = same ? held : { slides: idsOf(atOnce ? near : kept), all }
  if (!same) setHeld(drawn)
  const drawNext = useLatestCallback(() => {
    const nearest = waiting.toSorted((one, two) => Math.abs(one.index - current) - Math.abs(two.index - current))
    setHeld({ slides: idsOf([...kept, ...nearest.slice(0, slidesATurn)]), all: false })
  })
  useEffect(() => {
    if (held.all) return
    let turn: ReturnType<typeof setTimeout> | undefined
    const frame = requestAnimationFrame(() => {
      turn = setTimeout(drawNext)
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(turn)
    }
  }, [held, drawNext])
  return drawn.slides
}
