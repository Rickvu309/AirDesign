import type { FilmShot, OpenFilm, Shot } from "@airdesign/film"
import { useEffect, useMemo, useRef } from "react"
import { framesIn } from "@/film-watch/film-time"
import { askStill } from "./still-line"
import type { AnyFilm } from "@/film-read/read-film"

const mostPictures = { photos: 6, layers: 24 } as const
export const ratios: Readonly<Record<AnyFilm["shape"], number>> = { "16:9": 16 / 9, "1:1": 1, "9:16": 9 / 16 }

type Wanted = {
  readonly player: OpenFilm | null
  readonly film: AnyFilm
  readonly shot: FilmShot
  readonly width: number
  readonly height: number
  readonly redraws: number
}

function thingsIn({ shots, material }: AnyFilm, shot: FilmShot): string {
  if (!("actors" in shot)) return ""
  const found = new Set<Shot | AnyFilm["material"][number]>([shot])
  for (const each of found) {
    const next =
      "actors" in each
        ? each.actors.map(({ cast }) => material.find(({ id }) => id === cast))
        : [
            shots.find(
              (other): other is Shot => "actors" in other && "shot" in each.from && other.id === each.from.shot,
            ),
          ]
    for (const one of next) if (one !== undefined) found.add(one)
  }
  return JSON.stringify([...found])
}

const comesFrom = (shot: FilmShot | undefined) =>
  shot !== undefined && "layers" in shot && (shot.join !== undefined || shot.same !== undefined)

function besides({ shots }: AnyFilm, shot: FilmShot): readonly (FilmShot | undefined)[] {
  const shown = shots.filter(({ skipped }) => skipped !== true)
  const at = shown.findIndex(({ id }) => id === shot.id)
  if (at === -1) return []
  const next = shown[at + 1]
  return [comesFrom(shot) ? shown[at - 1] : undefined, comesFrom(next) ? next : undefined]
}

export function ShotPicture({ player, film, shot, redraws, width, height, at }: Wanted & { readonly at: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scale = Math.min(2, window.devicePixelRatio)
  const across = Math.round(width * scale)
  const down = Math.round(height * scale)
  const { bpm, fps } = film
  const things = useMemo(() => thingsIn(film, shot), [film, shot])
  const [before, next] = besides(film, shot)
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
  }, [player, shot, bpm, fps, things, before, next, redraws, at, across, down])
  return <canvas ref={canvas} width={across} height={down} className="shrink-0" style={{ width, height }} />
}

export function ShotPictures({ width, height, ...wanted }: Wanted) {
  const across = Math.round(height * ratios[wanted.film.shape])
  const count = Math.min(
    mostPictures["layers" in wanted.shot ? "layers" : "photos"],
    Math.max(1, Math.ceil(width / across)),
  )
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 flex">
      {Array.from({ length: count }, (_, index) => (
        <ShotPicture key={index} {...wanted} width={across} height={height} at={(index + 0.5) / count} />
      ))}
    </span>
  )
}
