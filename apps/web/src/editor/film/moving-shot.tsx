import type { Shot } from "@airdesign/film"
import { useEffect, useRef, useState } from "react"
import { useWatchedValue } from "@/lib/watched"
import { framesIn } from "@/film-watch/film-time"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { AnyFilm } from "@/film-read/read-film"

const restsAt = 0.6
const mostPixels = 960
export const quickPasses = 4
const quickPixels = 480

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

export function MovingShot({
  player: { player, playing, trouble },
  film: { bpm, fps, material },
  shot,
  width,
  height,
  stillPasses,
  watched,
  allDrawn,
  onDrawn,
}: {
  readonly player: FilmPlayer
  readonly film: AnyFilm
  readonly shot: Shot
  readonly width: number
  readonly height: number
  readonly stillPasses: number
  readonly watched: boolean
  readonly allDrawn: boolean
  readonly onDrawn: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(false)
  const busy = useWatchedValue(playing)
  const moves = !busy && trouble === null && (watched || (allDrawn && !shown))
  const scale = Math.min(2, window.devicePixelRatio, Math.max(1, mostPixels / Math.max(width, height)))
  const across = Math.round(width * scale)
  const down = Math.round(height * scale)
  const drawnOnce = useRef(false)
  useEffect(() => {
    if (player === null) return
    let left = false
    const frames = framesIn({ bpm, fps }, shot.beats)
    const paint = async (frame: number, passes: number, most = mostPixels) => {
      const share = Math.min(1, most / Math.max(across, down))
      const size = { width: Math.round(across * share), height: Math.round(down * share) }
      const image = await player.draw(shot, Math.floor(frame), size, passes)
      if (!left && image !== null) canvas.current?.getContext("2d")?.drawImage(image, 0, 0, across, down)
      image?.close()
      return image !== null
    }
    const run = async () => {
      let drawn = await (drawnOnce.current
        ? paint(frames * restsAt, stillPasses)
        : paint(frames * restsAt, quickPasses, quickPixels))
      if (left) return
      if (!drawnOnce.current) {
        drawnOnce.current = true
        onDrawn()
      }
      if (!moves || calm()) return
      const began = await nextFrame()
      while (!left && drawn) {
        const gone = (((await nextFrame()) - began) / 1000) * fps
        if (!watched && gone >= frames) {
          setShown(true)
          return
        }
        drawn = await paint((frames * restsAt + gone) % frames, 2)
      }
    }
    void run()
    return () => {
      left = true
    }
  }, [player, shot, bpm, fps, material, across, down, stillPasses, moves, watched, onDrawn])
  return <canvas ref={canvas} width={across} height={down} className="block" style={{ width, height }} />
}
