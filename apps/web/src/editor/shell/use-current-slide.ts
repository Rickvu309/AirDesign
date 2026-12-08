import * as doom from "@airdesign/doom"
import { useEffect, useState } from "react"
import { slideAddressOf, slideAddressRead } from "@/lib/slide-address"

type Held = { readonly id: doom.NodeId | null; readonly index: number }

function addressed(): Held {
  const read = slideAddressRead(window.location.search)
  return { id: (read === null ? undefined : doom.readNodeId(read)) ?? null, index: 0 }
}

function heldIn(held: Held, slides: readonly doom.NodeId[]): Held {
  const found = held.id === null ? -1 : slides.indexOf(held.id)
  const index = found === -1 ? Math.max(0, Math.min(held.index, slides.length - 1)) : found
  const slide = slides[index]
  return slide === undefined || (slide === held.id && index === held.index) ? held : { id: slide, index }
}

export function useCurrentSlide(slides: readonly doom.NodeId[]) {
  const [held, setHeld] = useState(() => heldIn(addressed(), slides))
  const shown = heldIn(held, slides)
  if (shown !== held) {
    console.log("HELDSET", JSON.stringify(held), JSON.stringify(shown))
    setHeld(shown)
  }
  const slide = slides[shown.index]
  useEffect(() => {
    if (slide === undefined) return
    const next = slideAddressOf(window.location, slide)
    if (next !== window.location.pathname + window.location.search + window.location.hash)
      window.history.replaceState(window.history.state, "", next)
  }, [slide])
  return [slide, (id: doom.NodeId) => setHeld({ id, index: Math.max(0, slides.indexOf(id)) })] as const
}
