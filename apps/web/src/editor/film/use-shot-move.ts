import { type PointerEvent, useEffect, useRef, useState } from "react"
import type { FilmCut } from "@/film-read/read-film"

const slack = 4
const edge = 40
const fastest = 14

export type ShotMove = { readonly slide: FilmCut["slide"]; readonly beat: number }

type Carried = {
  readonly slide: FilmCut["slide"]
  readonly from: number
  readonly grip: number
  readonly track: HTMLElement
  readonly strip: HTMLElement
  readonly pointer: number
  beatWidth: number
  x: number
  moving: boolean
}

const placed = ({ slide, x, grip, track, beatWidth }: Carried): ShotMove => ({
  slide,
  beat: (x - track.getBoundingClientRect().left) / beatWidth - grip,
})

export function useShotMove(onDrop: (slide: FilmCut["slide"], beat: number) => void) {
  const carried = useRef<Carried | null>(null)
  const [move, setMove] = useState<ShotMove | null>(null)
  const held = move !== null
  useEffect(() => {
    if (!held) return
    let turn = 0
    const pull = () => {
      const now = carried.current
      if (now === null) return
      const { left, right } = now.strip.getBoundingClientRect()
      const past = Math.min(0, now.x - left - edge) + Math.max(0, now.x - right + edge)
      const was = now.strip.scrollLeft
      now.strip.scrollLeft += Math.max(-fastest, Math.min(fastest, past / 3))
      if (now.strip.scrollLeft !== was) setMove(placed(now))
      turn = requestAnimationFrame(pull)
    }
    turn = requestAnimationFrame(pull)
    return () => cancelAnimationFrame(turn)
  }, [held])
  const end = () => {
    const now = carried.current
    carried.current = null
    setMove(null)
    if (now?.track.hasPointerCapture(now.pointer) === true) now.track.releasePointerCapture(now.pointer)
    return now?.moving === true ? now : null
  }
  return {
    move,
    take: (
      event: PointerEvent<HTMLElement>,
      { tile, ...at }: Pick<Carried, "slide" | "strip" | "beatWidth"> & { readonly tile: Element },
    ) => {
      carried.current = {
        ...at,
        pointer: event.pointerId,
        from: event.clientX,
        grip: (event.clientX - tile.getBoundingClientRect().left) / at.beatWidth,
        track: event.currentTarget,
        x: event.clientX,
        moving: false,
      }
    },
    carry: (event: PointerEvent<HTMLElement>, beatWidth: number): boolean => {
      const now = carried.current
      if (now === null) return false
      now.x = event.clientX
      now.beatWidth = beatWidth
      now.moving ||= Math.abs(now.x - now.from) >= slack
      if (now.moving) setMove(placed(now))
      return true
    },
    drop: () => {
      const now = end()
      if (now === null) return
      const { slide, beat } = placed(now)
      onDrop(slide, beat)
    },
    cancel: () => end() !== null,
  }
}

export type ShotMoving = ReturnType<typeof useShotMove>
