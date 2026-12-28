import { exportBaseName } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { filmShapeCopy } from "@/copy/film-shape-copy"
import type { AnyFilm } from "@/film-read/read-film"
import { useViewWhile } from "@/lib/doom-slice"
import { useOpenProduct } from "@/lib/open-product"
import type { EditorClient } from "../deck-session/index"
import {
  type Making,
  type ReadFilms,
  useExportTime,
  useFilmExport,
  type VideoWish,
  videoQualities,
  videoSizes,
} from "./film-export"
import { type Cover, SaveCover } from "./film-cover"
import { type FilmFormats, useFilmFormats } from "./film-formats"
import { useWatchedValue } from "@/lib/watched"
import { clockShown, lengthOf } from "@/film-watch/film-time"
import type { FilmPlayer } from "@/film-watch/use-film-player"

const words = filmCopy.export

function Choice<Each extends string | number>({
  label,
  all,
  names,
  chosen,
  onChoose,
}: {
  readonly label: string
  readonly all: readonly Each[]
  readonly names: Readonly<Record<Each, string>>
  readonly chosen: Each
  readonly onChoose: (each: Each) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-4">
      <span id={id} className="w-14 shrink-0 text-[length:var(--type-dense)] text-muted-foreground">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="grid flex-1 auto-cols-fr grid-flow-col gap-1 rounded-[var(--shape-card)] bg-canvas p-1"
      >
        {all.map((each) => (
          <Button
            key={each}
            type="button"
            variant="choice"
            size="choice"
            role="radio"
            aria-checked={each === chosen}
            onClick={() => onChoose(each)}
          >
            {names[each]}
          </Button>
        ))}
      </div>
    </div>
  )
}

function Time({
  film,
  wish,
  films,
}: {
  readonly film: FilmPlayer
  readonly wish: VideoWish
  readonly films: ReadFilms | null
}) {
  const time = useExportTime(film.player, wish, useWatchedValue(film.drawn), films)
  return (
    <p className="flex min-h-6 items-center gap-4 text-[length:var(--type-dense)] text-muted-foreground">
      <span className="w-14 shrink-0">{words.time}</span>
      <span className="tabular-nums">{words.takes(film.trouble === null ? time : "unknown")}</span>
    </p>
  )
}

function Progress({ making }: { readonly making: Extract<Making, { kind: "making" }> }) {
  const percent = Math.floor(making.share * 100)
  const { row } = making
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-[length:var(--type-dense)] tabular-nums">
        <span className="font-medium text-foreground">{words.percent(percent)}</span>
        <span className="text-muted-foreground">{words.left(making.left)}</span>
      </div>
      <div
        role="progressbar"
        aria-label={words.making}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full origin-left rounded-full bg-primary"
          style={{ transform: `scaleX(${String(making.share)})` }}
        />
      </div>
      {row === null ? null : (
        <p className="text-[length:var(--type-dense)] text-foreground">
          {filmShapeCopy.making(row.shape, row.at, row.count)}
        </p>
      )}
    </div>
  )
}

function Saves({ saves }: Pick<Done, "saves">) {
  return (
    <div className="flex items-center gap-4">
      <span className="w-14 shrink-0 text-[length:var(--type-dense)] text-muted-foreground">
        {filmShapeCopy.saveLabel}
      </span>
      <div className="grid flex-1 auto-cols-fr grid-flow-col gap-1">
        {saves.map(({ shape, save }) => (
          <Button
            key={shape}
            type="button"
            variant="outline"
            size="dense-dialog"
            aria-label={filmShapeCopy.save(shape)}
            onClick={save}
          >
            {filmShapeCopy.names[shape]}
          </Button>
        ))}
      </div>
    </div>
  )
}

type Done = Exclude<Making, { kind: "idle" | "making" }>

function once(read: FilmFormats["read"], view: doom.Doom): ReadFilms {
  let films: ReturnType<ReadFilms> | null = null
  const again = (reason: unknown) => {
    films = null
    throw reason
  }
  return () => (films ??= read(view).then((all) => all.map(({ film }) => film), again))
}

function harmIn({ saves, flashes }: Done, fps: number): string | null {
  if (flashes.length === 0) return null
  const partsOf = (shape: doom.FilmShape) =>
    flashes
      .filter((each) => each.shape === shape)
      .map(({ from, to }) => [clockShown(from, fps), clockShown(to, fps)] as const)
  const told = saves.map(({ shape }) => ({ shape, parts: partsOf(shape) })).filter(({ parts }) => parts.length > 0)
  if (saves.length === 1) return words.flashes(told[0]!.parts)
  return [...told.map(({ shape, parts }) => filmShapeCopy.flashes(shape, parts)), filmShapeCopy.flashHarm].join(" ")
}

function madeWords({ kind, saves }: Done): string | null {
  if (kind === "failed") return null
  if (kind === "stopped") return filmShapeCopy.stopped(saves.map(({ shape }) => shape))
  return saves.length > 1 ? filmShapeCopy.allMade(saves.length) : words.made
}

function failedWords({ kind, row, saves }: Done): string | null {
  if (kind !== "failed") return null
  if (row === null) return words.failed
  return filmShapeCopy.failed(
    row.shape,
    saves.map(({ shape }) => shape),
  )
}

export function ExportControl({
  client,
  film,
  name,
  shown,
  shape,
  deck,
  typefaces,
  onBusy,
  say,
}: {
  readonly client: EditorClient
  readonly film: FilmPlayer
  readonly name: string
  readonly shown: AnyFilm
  readonly shape: doom.FilmShape
  readonly deck: string
  readonly typefaces: { readonly lost: readonly string[]; readonly trying: boolean }
  readonly onBusy: (busy: boolean) => void
  readonly say: (text: string) => void
}) {
  const product = useOpenProduct()
  const { made: first, all, read } = useFilmFormats(client)
  const [wish, setWish] = useState<VideoWish>({ size: 1080, quality: "best" })
  const [wanted, setWanted] = useState(false)
  const every = wanted && all.length > 1
  const view = useViewWhile(client, every)
  const films = useMemo(() => (every ? once(read, view) : null), [every, read, view])
  const { making, make, stop } = useFilmExport(film.player)
  const [exported, setExported] = useState<(Cover & { readonly lost: readonly string[] }) | null>(null)
  const { kind } = making
  const seconds = lengthOf(shown) / shown.fps
  const done = making.kind === "idle" || making.kind === "making" ? null : making
  const isKept = exported !== null && (kind === "making" || (done !== null && done.saves.length > 0))
  const { lost, trying } = isKept ? { lost: exported.lost, trying: false } : typefaces
  const harm = done === null ? null : harmIn(done, shown.fps)
  const failed = done === null ? null : failedWords(done)
  const made = done === null ? null : madeWords(done)
  const alone = done?.kind === "made" && done.saves.length === 1 ? done.saves[0]! : null
  const about = every ? filmShapeCopy.about(seconds, all.length, wish.quality) : words.about(seconds, wish.quality)
  const latest = useRef({ onBusy, say })
  useEffect(() => {
    latest.current = { onBusy, say }
  })
  useEffect(() => {
    latest.current.onBusy(kind === "making")
    if (made !== null) latest.current.say(made)
    if (failed !== null) toast.refusal(failed)
    if (harm !== null) toast.refusal(harm)
  }, [kind, made, failed, harm])
  useEffect(() => () => latest.current.onBusy(false), [])
  const percent = making.kind === "making" ? words.percent(Math.floor(making.share * 100)) : null
  const file = exportBaseName(name, product)
  const named = (each: doom.FilmShape) => `${file} ${filmShapeCopy.suffix(each)}`
  const cover = shape === first ? file : named(shape)
  const videos = async (live: () => boolean) => {
    if (!every) return [{ shape, name: `${cover}.mp4` }]
    const each = await read(client.view())
    const [one] = each
    const lost = [...new Set(each.flatMap((video) => video.lost))]
    if (one !== undefined && live())
      setExported({ film: one.film, size: wish.size, name: `${named(one.shape)}.png`, lost })
    return each.map(({ film, shape }) => ({ film, shape, name: `${named(shape)}.mp4` }))
  }
  const start = () => {
    setExported({ film: shown, size: wish.size, name: `${cover}.png`, lost: typefaces.lost })
    void make(wish, videos)
  }
  return (
    <Popover>
      <PopoverTrigger
        render={<Button type="button" variant="signature" size="dialog-press" disabled={film.player === null} />}
        aria-label={percent === null ? undefined : words.done(percent)}
      >
        <span className="tabular-nums">{percent ?? words.action}</span>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} aria-label={words.title} className="w-84">
        <div className="flex flex-col gap-4 p-1.5">
          {making.kind === "making" ? (
            <Progress making={making} />
          ) : (
            <div className="flex flex-col gap-2">
              {all.length > 1 ? (
                <Choice
                  label={filmShapeCopy.label}
                  all={["this", "every"]}
                  names={{ this: filmShapeCopy.names[shape], every: filmShapeCopy.every(all, shape) }}
                  chosen={every ? "every" : "this"}
                  onChoose={(each) => setWanted(each === "every")}
                />
              ) : null}
              <Choice
                label={words.quality}
                all={videoQualities}
                names={words.qualities}
                chosen={wish.quality}
                onChoose={(quality) => setWish({ ...wish, quality })}
              />
              <Choice
                label={words.size}
                all={videoSizes}
                names={words.sizes}
                chosen={wish.size}
                onChoose={(size) => setWish({ ...wish, size })}
              />
              <Time film={film} wish={wish} films={films} />
            </div>
          )}
          {failed === null ? (
            <p className="text-[length:var(--type-dense)] text-pretty text-muted-foreground">
              {making.kind === "making" ? words.working : (made ?? about)}
            </p>
          ) : (
            <p className="text-[length:var(--type-dense)] text-pretty text-danger-text">{failed}</p>
          )}
          {harm === null ? null : (
            <p className="text-[length:var(--type-dense)] text-pretty text-danger-text">{harm}</p>
          )}
          {lost.length === 0 ? null : (
            <p className="text-[length:var(--type-dense)] text-pretty text-danger-text">
              {trying ? filmCopy.loadingTypeface(lost) : filmCopy.lostTypeface(lost)}
            </p>
          )}
          {done === null || alone !== null || done.saves.length === 0 ? null : <Saves saves={done.saves} />}
          <div className="flex flex-wrap justify-end gap-2">
            {alone === null ? null : (
              <Button type="button" variant="outline" size="dense-dialog" onClick={alone.save}>
                {words.again}
              </Button>
            )}
            {isKept && done !== null ? <SaveCover deck={deck} cover={exported} /> : null}
            {making.kind === "making" ? (
              <Button key="stop" type="button" variant="outline" size="dense-dialog" onClick={stop}>
                {words.stop}
              </Button>
            ) : (
              <Button key="make" type="button" size="dense-dialog" onClick={start}>
                {every ? filmShapeCopy.make : words.make}
              </Button>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
