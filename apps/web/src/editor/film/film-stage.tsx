import { type ReactNode, useLayoutEffect, useRef, useState } from "react"
import { filmCopy } from "@/copy/film-copy"
import type { FilmPlayer } from "./use-film-player"
import { ratios } from "./shot-pictures"
import { useRoom } from "./use-room"
import type { AnyFilm } from "@/film-read/read-film"

export const edge = { side: 28, top: 68 } as const
const mostPixels = 1920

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
  children,
}: {
  readonly shape: AnyFilm["shape"]
  readonly ground: string
  readonly film: FilmPlayer
  readonly below: number
  readonly children?: ReactNode
}) {
  const [room, setHost] = useRoom()
  const [first] = useState(ground)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const { player, frame, setCanvas } = film
  const { width, height } = fitted(room, shape, below)
  const scale = Math.min(window.devicePixelRatio, mostPixels / Math.max(width, height))
  const across = Math.round(width * scale)
  const down = Math.round(height * scale)
  useLayoutEffect(() => {
    const shown = canvas.current
    if (shown === null) return
    if (shown.width !== across || shown.height !== down) {
      const was = player === null ? null : new OffscreenCanvas(shown.width, shown.height)
      was?.getContext("2d")?.drawImage(shown, 0, 0)
      shown.width = across
      shown.height = down
      const pen = shown.getContext("2d", { alpha: false })
      if (pen !== null) {
        pen.fillStyle = first
        pen.fillRect(0, 0, across, down)
        if (was !== null) pen.drawImage(was, 0, 0, across, down)
      }
    }
    player?.seek(frame.get())
  }, [across, down, first, player, frame])
  return (
    <div ref={setHost} className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
      <canvas
        ref={(element) => {
          canvas.current = element
          setCanvas(element)
        }}
        role="img"
        aria-label={filmCopy.stage}
        data-film-stage
        className="absolute left-1/2 -translate-x-1/2 rounded-xs shadow-[0_0_0_1px_var(--black-6),0_12px_40px_var(--black-8)]"
        style={{ width, height, top: edge.top + (room.height - edge.top - below - height) / 2 }}
      />
      {children}
    </div>
  )
}
