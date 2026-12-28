import type { ReactNode } from "react"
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

export function FilmStage({
  shape,
  ground,
  film,
  below,
  over,
  children,
}: {
  readonly shape: AnyFilm["shape"]
  readonly ground: string
  readonly film: FilmPlayer
  readonly below: number
  readonly over?: (picture: PictureSpot) => ReactNode
  readonly children?: ReactNode
}) {
  const [room, setHost] = useRoom()
  const { width, height } = fitted(room, shape, below)
  const top = edge.top + (room.height - edge.top - below - height) / 2
  return (
    <div ref={setHost} className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
      <FilmSheet
        film={film}
        ground={ground}
        width={width}
        height={height}
        className="left-1/2 -translate-x-1/2 rounded-xs shadow-[0_0_0_1px_var(--black-6),0_12px_40px_var(--black-8)]"
        style={{ top }}
      />
      {over?.({ left: (room.width - width) / 2, top, width, height })}
      {children}
    </div>
  )
}
