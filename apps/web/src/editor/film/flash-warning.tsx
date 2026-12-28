import * as doom from "@airdesign/doom"
import { Button } from "@/components/ui/button"
import { filmShapeCopy as words } from "@/copy/film-shape-copy"
import type { AnyFilm } from "@/film-read/read-film"
import type { Flash } from "./film-export"
import { clockShown, shotAt } from "@/film-watch/film-time"

type FlashMoment = Pick<Flash, "from" | "to"> & { readonly each: readonly Flash[] }

const paints = (view: doom.Doom) =>
  new Map([...view.nodes].flatMap(([id, node]) => (doom.isLive(node) ? [[id, node] as const] : [])))
const drawn = (node: doom.Node | undefined) => node && { ...node, rev: 0, name: "", hand: null }

export function sameVideo(made: doom.Doom, now: doom.Doom): boolean {
  if (made.nodes === now.nodes) return true
  const [was, is] = [paints(made), paints(now)]
  return (
    was.size === is.size &&
    [...is].every(([id, node]) => was.get(id) === node || doom.sameValue(drawn(was.get(id)), drawn(node)))
  )
}

export const momentsOf = (flashes: readonly Flash[]): readonly FlashMoment[] =>
  flashes
    .toSorted((one, other) => one.from - other.from)
    .reduce<readonly FlashMoment[]>((all, flash) => {
      const last = all.at(-1)
      if (last === undefined || flash.from > last.to) return [...all, { from: flash.from, to: flash.to, each: [flash] }]
      return [...all.slice(0, -1), { from: last.from, to: Math.max(last.to, flash.to), each: [...last.each, flash] }]
    }, [])

export const calmWish = (moments: readonly FlashMoment[], film: AnyFilm, formats: number) =>
  words.calm(
    moments.map(({ from, to, each }) => ({
      from: clockShown(from, film.fps),
      to: clockShown(to, film.fps),
      shots: [shotAt(film, from) + 1, shotAt(film, to - 1) + 1],
      shapes: formats > 1 ? [...new Set(each.map(({ shape }) => shape))] : [],
    })),
  )

export function FlashWarning({
  moments,
  turn,
  film,
  shape,
  formats,
  onShow,
  onAsk,
}: {
  readonly moments: readonly FlashMoment[]
  readonly turn: number
  readonly film: AnyFilm
  readonly shape: doom.FilmShape
  readonly formats: number
  readonly onShow: (shape: doom.FilmShape, frame: number) => void
  readonly onAsk: (text: string) => void
}) {
  const next = moments[turn % moments.length]
  if (next === undefined) return null
  const shown = next.each.find((flash) => flash.shape === shape) ?? next.each[0]!
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[length:var(--type-dense)] text-pretty text-danger-text">{words.flashes(moments.length)}</p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="dense-dialog" onClick={() => onShow(shown.shape, shown.from)}>
          {words.showFlash}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="dense-dialog"
          onClick={() => onAsk(calmWish(moments, film, formats))}
        >
          {words.calmFlashes(moments.length)}
        </Button>
      </div>
    </div>
  )
}
