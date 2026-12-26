import type { Film, OpenFilm, Shot } from "@airdesign/film"
import { useEffect, useMemo, useRef } from "react"
import { framesIn } from "./film-time"
import { askStill } from "./still-line"

const mostPictures = 6
export const ratios: Readonly<Record<Film["shape"], number>> = { "16:9": 16 / 9, "1:1": 1, "9:16": 9 / 16 }

type Wanted = {
  readonly player: OpenFilm | null
  readonly film: Film
  readonly shot: Shot
  readonly width: number
  readonly height: number
  readonly redraws: number
}

function thingsIn({ shots, material }: Film, shot: Shot): string {
  const found = new Set<Shot | Film["material"][number]>([shot])
  for (const each of found) {
    const next =
      "actors" in each
        ? each.actors.map(({ cast }) => material.find(({ id }) => id === cast))
        : [shots.find(({ id }) => "shot" in each.from && id === each.from.shot)]
    for (const one of next) if (one !== undefined) found.add(one)
  }
  return JSON.stringify([...found])
}

export function ShotPicture({ player, film, shot, redraws, width, height, at }: Wanted & { readonly at: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scale = Math.min(2, window.devicePixelRatio)
  const across = Math.round(width * scale)
  const down = Math.round(height * scale)
  const { bpm, fps } = film
  const things = useMemo(() => thingsIn(film, shot), [film, shot])
  useEffect(() => {
    if (player === null) return
    let left = false
    const moment = framesIn({ bpm, fps }, shot.beats * at)
    const still = askStill(player, [shot, moment, { width: across, height: down }])
    void still.image.then((image) => {
      if (!left && image !== null) canvas.current?.getContext("2d")?.drawImage(image, 0, 0)
      image?.close()
    })
    return () => {
      left = true
      still.leave()
    }
  }, [player, shot, bpm, fps, things, redraws, at, across, down])
  return <canvas ref={canvas} width={across} height={down} className="shrink-0" style={{ width, height }} />
}

export function ShotPictures({ width, height, ...wanted }: Wanted) {
  const across = Math.round(height * ratios[wanted.film.shape])
  const count = Math.min(mostPictures, Math.max(1, Math.ceil(width / across)))
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 flex">
      {Array.from({ length: count }, (_, index) => (
        <ShotPicture key={index} {...wanted} width={across} height={height} at={(index + 0.5) / count} />
      ))}
    </span>
  )
}
