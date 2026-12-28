import { type CSSProperties, useLayoutEffect, useRef, useState } from "react"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import type { FilmPlayer } from "./use-film-player"

const mostPixels = 1920

export function FilmSheet({
  film: { player, frame, setCanvas },
  ground,
  width,
  height,
  className,
  style,
}: {
  readonly film: FilmPlayer
  readonly ground: string
  readonly width: number
  readonly height: number
  readonly className?: string
  readonly style?: CSSProperties
}) {
  const [first] = useState(ground)
  const canvas = useRef<HTMLCanvasElement | null>(null)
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
    <canvas
      ref={(element) => {
        canvas.current = element
        setCanvas(element)
      }}
      role="img"
      aria-label={filmCopy.stage}
      data-film-stage
      className={cn("absolute", className)}
      style={{ width, height, ...style }}
    />
  )
}
