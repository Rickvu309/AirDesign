import type * as doom from "@airdesign/doom"
import type { OpenFilm } from "@airdesign/film"
import { useCallback, useEffect, useRef, useState } from "react"
import { filmCopy } from "@/copy/film-copy"
import { saveFile } from "@/lib/save-file"
import type { AnyFilm } from "@/film-read/read-film"
import type { VideoFile } from "./send-video"

export const videoSizes = [720, 1080, 2160] as const
export type VideoSize = (typeof videoSizes)[number]
type Video = { readonly name: string; readonly shape: doom.FilmShape; readonly film?: AnyFilm }
type Saved = { readonly shape: doom.FilmShape; readonly file: VideoFile; readonly save: () => void }
type Row = { readonly shape: doom.FilmShape; readonly at: number; readonly count: number }
export type Flash = { readonly shape: doom.FilmShape; readonly from: number; readonly to: number }
export type ExportTime = number | "soon" | "unknown" | null
type Done = { readonly saves: readonly Saved[]; readonly flashes: readonly Flash[] }
export type Waits = { readonly for: "sound" } | { readonly for: "typeface"; readonly names: readonly string[] }
export type Making =
  | { readonly kind: "idle" }
  | {
      readonly kind: "making"
      readonly share: number
      readonly left: number | null
      readonly row: Row | null
      readonly waits?: Waits | undefined
    }
  | ({ readonly kind: "made" | "failed" | "stopped"; readonly row: Row | null; readonly isBlack?: boolean } & Done)

type Exporter = Pick<OpenFilm, "export">
type Estimator = Pick<OpenFilm, "estimate">

const joined = (shape: doom.FilmShape, flashes: readonly Omit<Flash, "shape">[]) =>
  flashes
    .toSorted((one, other) => one.from - other.from)
    .reduce<readonly Flash[]>((all, { from, to }) => {
      const last = all.at(-1)
      if (last === undefined || from > last.to) return [...all, { shape, from, to }]
      return [...all.slice(0, -1), { shape, from: last.from, to: Math.max(last.to, to) }]
    }, [])

const told = 0.03
const nothing: Done = { saves: [], flashes: [] }
export const idle: Making = { kind: "idle" }
export const begun: Making = { kind: "making", share: 0, left: null, row: null }
export const cutShort: Making = { kind: "failed", row: null, ...nothing }

type InMaking = Extract<Making, { kind: "making" }>

export const shareSaid = ({ share }: InMaking): string | null =>
  share === 0 ? null : filmCopy.export.percent(Math.floor(share * 100))

export function leftSaid({ share, left, waits }: InMaking): string {
  if (waits?.for === "typeface") return filmCopy.loadingTypeface(waits.names)
  if (waits?.for === "sound") return filmCopy.export.soundComes
  return share === 0 ? filmCopy.export.starting : filmCopy.export.left(left)
}

export function secondsLeft(first: number, share: number, elapsed: number): number | null {
  const done = share - first
  return done < told ? null : (elapsed / done) * (1 - share)
}

const inAll = (seconds: readonly (number | null)[]) =>
  seconds.reduce<number | null>((sum, each) => (sum === null || each === null ? null : sum + each), 0)

export type ReadFilms = () => Promise<readonly AnyFilm[]>

export function useExportTime(
  player: Estimator | null,
  size: VideoSize,
  drawn: number,
  films: ReadFilms | null = null,
): ExportTime {
  const [told, setTold] = useState<{
    readonly size: VideoSize
    readonly films: ReadFilms | null
    readonly time: ExportTime
  } | null>(null)
  const time = told?.size === size && told.films === films ? told.time : null
  const news = time === "soon" ? drawn : Math.floor(drawn * 20)
  useEffect(() => {
    let left = false
    const tell = (time: ExportTime) => {
      if (!left) setTold({ size, films, time })
    }
    const look = { short: size }
    const estimated = async (from: Estimator) => {
      if (films === null) return from.estimate(look)
      return inAll(await Promise.all((await films()).map(async (film) => from.estimate({ ...look, film }))))
    }
    if (player !== null)
      estimated(player).then(
        (seconds) => tell(seconds ?? "soon"),
        () => tell("unknown"),
      )
    return () => {
      left = true
    }
  }, [player, films, size, news])
  return time === "soon" && drawn === 1 ? "unknown" : time
}

export function useFilmExport(
  player: Exporter | null,
  begins: Making = idle,
  time: Pick<Performance, "now"> = performance,
) {
  const [making, setMaking] = useState(begins)
  const running = useRef<{ readonly halt: AbortController; done: Done } | null>(null)
  const stop = useCallback(() => {
    const done = running.current?.done ?? nothing
    running.current?.halt.abort()
    running.current = null
    setMaking(done.saves.length === 0 ? idle : { kind: "stopped", row: null, ...done })
  }, [])
  useEffect(
    () => () => {
      running.current?.halt.abort()
      running.current = null
    },
    [],
  )
  const make = async (
    size: VideoSize,
    videos: (live: () => boolean, waits: (now: Waits) => void) => Promise<readonly Video[]>,
  ) => {
    if (player === null || running.current !== null) return
    const mine = { halt: new AbortController(), done: nothing }
    running.current = mine
    const live = () => running.current === mine
    let first: { readonly share: number; readonly at: number } | null = null
    let row: Row | null = null
    const tell = (share: number) => {
      if (!live()) return
      first ??= { share, at: time.now() }
      const left = secondsLeft(first.share, share, (time.now() - first.at) / 1000)
      setMaking({ kind: "making", share, left, row })
    }
    const wait = (waits: Waits) => {
      if (live()) setMaking((now) => (now.kind === "making" ? { ...now, waits } : now))
    }
    setMaking(begun)
    try {
      const all = await videos(live, wait)
      for (const [at, { name, shape, film }] of all.entries()) {
        if (!live()) return
        row = all.length > 1 ? { shape, at: at + 1, count: all.length } : null
        let flashes: readonly Flash[] = []
        const blob = await player.export({
          short: size,
          ...(film === undefined ? {} : { film }),
          signal: mine.halt.signal,
          onWait: () => wait({ for: "sound" }),
          onProgress: (share) => tell((at + share) / all.length),
          onFlashes: (found) => {
            flashes = joined(shape, found)
          },
        })
        if (!live()) return
        const file = { blob, name }
        const save = () => saveFile(file)
        save()
        mine.done = {
          saves: [...mine.done.saves, { shape, file, save }],
          flashes: [...mine.done.flashes, ...flashes],
        }
      }
      setMaking({ kind: "made", row: null, ...mine.done })
    } catch (error) {
      const isBlack = error instanceof Error && error.name === "BlackVideo"
      if (live()) setMaking({ kind: "failed", row, ...(isBlack && { isBlack }), ...mine.done })
    } finally {
      if (live()) running.current = null
    }
  }
  return { making, make, stop }
}
