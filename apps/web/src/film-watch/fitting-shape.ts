import * as doom from "@airdesign/doom"
import { useMemo, useSyncExternalStore } from "react"

const upright = "(orientation: portrait)"
const phone = `(max-width: 639.98px) and ${upright}, (max-height: 479.98px) and (orientation: landscape)`
const liked = { upright: ["tall", "square"], sideways: ["wide", "square"] } as const

function useScreen(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const screen = window.matchMedia(query)
      screen.addEventListener("change", changed)
      return () => screen.removeEventListener("change", changed)
    },
    () => window.matchMedia(query).matches,
  )
}

function fittingShape(view: doom.Doom, isUpright: boolean): doom.FilmShape {
  const made = doom.shapeOf(doom.deckOf(view).size)
  const laid = [made, ...doom.shapesIn(view)]
  return liked[isUpright ? "upright" : "sideways"].find((shape) => laid.includes(shape)) ?? made
}

export function useFittingView(view: doom.Doom) {
  const isUpright = useScreen(upright)
  const isPhone = useScreen(phone)
  const shown = useMemo(() => doom.inShape(view, fittingShape(view, isUpright)), [view, isUpright])
  const { size } = doom.deckOf(shown)
  return { shown, ratio: size.w / size.h, fills: isPhone && (isUpright ? size.h > size.w : size.w > size.h) }
}
