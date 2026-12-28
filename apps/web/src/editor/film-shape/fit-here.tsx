import type * as doom from "@airdesign/doom"
import { type PointerEvent, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { filmShapeCopy as words } from "@/copy/film-shape-copy"
import { gestureFor } from "@/lib/gestures"
import type { FilmPlayer } from "@/film-watch/use-film-player"

type Picture = Readonly<Record<"left" | "top" | "width" | "height", number>>

type Edits = {
  readonly slide: doom.NodeId | undefined
  readonly ask: (text: string) => void
  readonly working: boolean
}

const below = 14

export function FitHere({
  shape,
  picture,
  film: { playing, frame, scrub },
  edits: { slide, ask, working },
}: {
  readonly shape: doom.FilmShape
  readonly picture: Picture
  readonly film: Pick<FilmPlayer, "playing" | "frame" | "scrub">
  readonly edits: Edits
}) {
  const [pressed, setAt] = useState<{ readonly x: number; readonly y: number; readonly on: string } | null>(null)
  const on = `${String(slide)} ${shape}`
  const at = pressed?.on === on ? pressed : null
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.button !== 0) return
    if (playing.get()) scrub(frame.get())
    const box = event.currentTarget.getBoundingClientRect()
    const [x, y] = [event.clientX - box.left, event.clientY - box.top]
    const { left, top, width, height } = picture
    setAt(x >= left && x <= left + width && y >= top && y <= top + height ? { x, y, on } : null)
  }
  useEffect(() => {
    if (at === null) return
    const close = (event: KeyboardEvent) => {
      if (gestureFor(event, "film") === "film-shut") setAt(null)
    }
    window.addEventListener("keydown", close)
    const stop = playing.subscribe(() => {
      if (playing.get()) setAt(null)
    })
    return () => {
      window.removeEventListener("keydown", close)
      stop()
    }
  }, [at, playing])
  return (
    <div data-fit-here className="absolute inset-0 overflow-hidden" onPointerDown={press}>
      {at === null ? null : (
        <div
          className="absolute -translate-x-1/2 rounded-lg shadow-[0_8px_20px_var(--black-20)]"
          style={{
            left: `clamp(7rem, ${String(at.x)}px, calc(100% - 7rem))`,
            top: `min(${String(at.y + below)}px, calc(100% - 3rem))`,
          }}
        >
          <Button
            type="button"
            variant="outline"
            size="dense-dialog"
            disabled={working}
            onClick={() => {
              setAt(null)
              ask(words.ask(shape))
            }}
          >
            {words.askAira(shape)}
          </Button>
        </div>
      )}
    </div>
  )
}
