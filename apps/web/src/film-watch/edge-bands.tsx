import { useEffect, useRef } from "react"
import { cn } from "@/lib/class-names"
import type { FilmPlayer } from "./use-film-player"

const corner = 4
const onGraphicsCard = 160

function takeCorner(from: HTMLCanvasElement, to: HTMLCanvasElement | null, isLast: boolean) {
  const pen = to?.getContext("2d", { alpha: false })
  if (pen === null || pen === undefined || from.width < corner || from.height < corner) return
  const [x, y] = isLast ? [from.width - corner, from.height - corner] : [0, 0]
  pen.imageSmoothingEnabled = true
  pen.drawImage(from, x, y, corner, corner, 0, 0, 1, 1)
  pen.imageSmoothingEnabled = false
  pen.drawImage(pen.canvas, 0, 0, 1, 1, 0, 0, pen.canvas.width, pen.canvas.height)
}

export function EdgeBands({ film: { canvas, paints }, sides }: { readonly film: FilmPlayer; readonly sides: boolean }) {
  const near = useRef<HTMLCanvasElement>(null)
  const far = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (canvas === null) return
    const draw = () => {
      takeCorner(canvas, near.current, false)
      takeCorner(canvas, far.current, true)
    }
    draw()
    return paints.subscribe(draw)
  }, [canvas, paints])
  const half = sides ? "h-full w-1/2" : "h-1/2 w-full"
  return (
    <div aria-hidden="true" className="absolute inset-0" data-film-bands>
      <canvas ref={near} width={onGraphicsCard} height={onGraphicsCard} className={cn("absolute top-0 left-0", half)} />
      <canvas
        ref={far}
        width={onGraphicsCard}
        height={onGraphicsCard}
        className={cn("absolute right-0 bottom-0", half)}
      />
    </div>
  )
}
