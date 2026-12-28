import type { ReactNode } from "react"
import { FirstPicture } from "@/film-first/first-picture"
import type { FirstKept } from "@/film-first/use-first-picture"
import { FilmSheet } from "@/film-watch/film-sheet"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { PictureSpot } from "../film-touch/index"
import { ratios } from "./shot-pictures"
import { useRoom } from "./use-room"
import type { AnyFilm } from "@/film-read/read-film"

export const edge = { side: 28, top: 68 } as const

function fitted(room: { readonly width: number; readonly height: number }, shape: AnyFilm["shape"], below: number) {
  const ratio = ratios[shape]
  const wide = Math.max(80, room.width - edge.side * 2)
  const tall = Math.max(80, room.height - edge.top - below)
  const width = Math.floor(Math.min(wide, tall * ratio))
  return { width, height: Math.floor(width / ratio) }
}

const framed = "left-1/2 -translate-x-1/2 rounded-xs shadow-[0_0_0_1px_var(--black-6),0_12px_40px_var(--black-8)]"

function useSpot(shape: AnyFilm["shape"], below: number) {
  const [room, setHost] = useRoom()
  const { width, height } = fitted(room, shape, below)
  const top = edge.top + (room.height - edge.top - below - height) / 2
  return { setHost, left: (room.width - width) / 2, top, width, height }
}

export function OpeningStage({ shape, first }: { readonly shape: AnyFilm["shape"]; readonly first: FirstKept | null }) {
  const { setHost, top, width, height } = useSpot(shape, edge.side)
  if (first === null) return <div aria-busy="true" className="flex-1" />
  return (
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col">
      <div ref={setHost} className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
        <FirstPicture address={first.address} className={framed} style={{ width, height, top }} />
      </div>
      <div className="shrink-0" style={{ height: first.under }} />
    </div>
  )
}

export function FilmStage({
  shape,
  ground,
  film,
  below,
  first,
  over,
  children,
}: {
  readonly shape: AnyFilm["shape"]
  readonly ground: string
  readonly film: FilmPlayer
  readonly below: number
  readonly first: FirstKept | null
  readonly over?: (picture: PictureSpot) => ReactNode
  readonly children?: ReactNode
}) {
  const { setHost, ...spot } = useSpot(shape, below)
  const { top, width, height } = spot
  return (
    <div ref={setHost} className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
      <FilmSheet film={film} ground={ground} width={width} height={height} className={framed} style={{ top }} />
      {first === null ? null : (
        <FirstPicture address={first.address} className={framed} style={{ top, width, height }} />
      )}
      {over?.(spot)}
      {children}
    </div>
  )
}
