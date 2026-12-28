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
  begun,
  cutShort,
  type Making,
  type ReadFilms,
  useExportTime,
  useFilmExport,
  type VideoSize,
  type VideoWish,
  videoQualities,
  videoSizes,
} from "./film-export"
import { type Cover, SaveCover } from "./film-cover"
import { type Unfinished, unfinishedExport, useExportMark } from "./unfinished-export"
import { useWhenOpen } from "./use-when-open"
import { type FilmFormats, useFilmFormats } from "./film-formats"
import { useWatchedValue } from "@/lib/watched"
import { lengthOf } from "@/film-watch/film-time"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import { FlashWarning, momentsOf, sameVideo } from "./flash-warning"

const words = filmCopy.export
const largest = 2160
const usual = 1080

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

function madeWords({ kind, saves }: Done): string | null {
  if (kind === "failed") return null
  if (kind === "stopped") return filmShapeCopy.stopped(saves.map(({ shape }) => shape))
  return saves.length > 1 ? filmShapeCopy.allMade(saves.length) : words.made
}

type Tried = { readonly making: Unfinished | null; readonly isCut: boolean }
type Order = Unfinished & { readonly film: AnyFilm; readonly view: doom.Doom; readonly quality: VideoWish["quality"] }

function failedWords({ kind, row, saves, isBlack }: Done, { making, isCut }: Tried): string | null {
  if (kind !== "failed") return null
  if (isBlack === true) return words.black
  if (row === null && making?.size === largest) return words.tooLarge
  if (isCut) return words.cutShort
  if (row === null) return words.failed
  return filmShapeCopy.failed(
    row.shape,
    saves.map(({ shape }) => shape),
  )
}

type Exported = Cover & {
  readonly lost: readonly string[]
  readonly asked: string
  readonly view: doom.Doom
}

export function ExportControl({
  client,
  film,
  name,
  shown,
  choice: { shape, choose },
  deck,
  typefaces,
  onBusy,
  away,
  say,
  ask,
}: {
  readonly client: EditorClient
  readonly film: FilmPlayer
  readonly name: string
  readonly shown: AnyFilm
  readonly choice: { readonly shape: doom.FilmShape; readonly choose: (shape: doom.FilmShape) => void }
  readonly deck: string
  readonly typefaces: { readonly lost: readonly string[]; readonly trying: boolean }
  readonly onBusy: (busy: boolean) => void
  readonly away: (news: (name: string) => string) => void
  readonly say: (text: string) => void
  readonly ask: (text: string) => void
}) {
  const product = useOpenProduct()
  const { made: first, all, read } = useFilmFormats(client)
  const [left] = useState(() => unfinishedExport(deck))
  const [wish, setWish] = useState<VideoWish>({
    size: left?.size === 720 ? left.size : usual,
    quality: "best",
  })
  const [wanted, setWanted] = useState(left?.of === "every")
  const [open, setOpen] = useState(false)
  const [turn, setTurn] = useState(0)
  const every = wanted && all.length > 1
  const view = useViewWhile(client, every)
  const films = useMemo(() => (every ? once(read, view) : null), [every, read, view])
  const [tried, setTried] = useState<Tried>({ making: left, isCut: left !== null })
  const { making: told, make, stop } = useFilmExport(film.player, left === null ? undefined : cutShort)
  const { isOpening, ask: askFor, drop } = useWhenOpen(film, (order: Order) => start(order))
  const making = isOpening ? begun : told
  const [exported, setExported] = useState<Exported | null>(null)
  const { kind } = making
  useExportMark(deck, kind === "making" ? tried.making : null)
  const seconds = lengthOf(shown) / shown.fps
  const done = making.kind === "idle" || making.kind === "making" ? null : making
  const isKept = exported !== null && (kind === "making" || (done !== null && done.saves.length > 0))
  const { lost, trying } = isKept ? { lost: exported.lost, trying: false } : typefaces
  const flashes = done?.flashes ?? []
  const moments = momentsOf(flashes)
  const flashing = moments.length
  const now = useViewWhile(client, flashing > 0)
  const stands = useMemo(() => exported !== null && sameVideo(exported.view, now), [exported, now])
  const orderOf = (size: VideoSize): Order => ({
    size,
    of: every ? "every" : shape,
    film: shown,
    view: client.view(),
    quality: wish.quality,
  })
  const askedFor = ({ of, size, quality }: Pick<Order, "of" | "size" | "quality">) => [of, size, quality].join(" ")
  const isAgain = kind === "made" && exported?.asked === askedFor({ ...wish, of: every ? "every" : shape })
  const failed = done === null ? null : failedWords(done, tried)
  const made = done === null ? null : madeWords(done)
  const alone = done?.kind === "made" && done.saves.length === 1 ? done.saves[0]! : null
  const about = every ? filmShapeCopy.about(seconds, all.length, wish.quality) : words.about(seconds, wish.quality)
  const isTooLarge = failed !== null && tried.making?.size === largest
  const back = useRef(left?.of)
  useEffect(() => {
    const of = back.current
    back.current = undefined
    if (of !== undefined && of !== "every" && of !== shape) choose(of)
  }, [shape, choose])
  const latest = useRef({ onBusy, away, say, open })
  useEffect(() => {
    latest.current = { onBusy, away, say, open }
  })
  useEffect(() => {
    latest.current.onBusy(kind === "making")
    const news = [made, failed, flashing === 0 ? null : filmShapeCopy.flashes(flashing)].filter((each) => each !== null)
    if (document.hidden && (made !== null || failed !== null))
      latest.current.away(made === null ? words.notMade : words.ready)
    if (latest.current.open) {
      if (news.length > 0) latest.current.say(news.join(" "))
      return
    }
    if (made !== null) latest.current.say(made)
    if (failed !== null) toast.refusal(failed)
    if (flashing > 0) toast.refusal(filmShapeCopy.flashNote(flashing))
  }, [kind, made, failed, flashing])
  useEffect(() => () => latest.current.onBusy(false), [])
  const percent = making.kind === "making" ? words.percent(Math.floor(making.share * 100)) : null
  const file = exportBaseName(name, product)
  const named = (each: doom.FilmShape) => `${file} ${filmShapeCopy.suffix(each)}`
  const videos = async (live: () => boolean, order: Order) => {
    const { of, size, film, view } = order
    if (of !== "every") return [{ shape: of, film, name: `${of === first ? file : named(of)}.mp4` }]
    const each = await read(view)
    const [one] = each
    const lost = [...new Set(each.flatMap((video) => video.lost))]
    if (one !== undefined && live())
      setExported({ film: one.film, size, name: `${named(one.shape)}.png`, lost, asked: askedFor(order), view })
    return each.map(({ film, shape }) => ({ film, shape, name: `${named(shape)}.mp4` }))
  }
  const start = (order: Order) => {
    const { size, of, film, view, quality } = order
    const cover = of === "every" || of === first ? file : named(of)
    setTried({ making: { size, of }, isCut: false })
    setExported({ film, size, name: `${cover}.png`, lost: typefaces.lost, asked: askedFor(order), view })
    setTurn(0)
    void make({ size, quality }, (live) => videos(live, order))
  }
  const makeSmaller = () => {
    setWish({ ...wish, size: usual })
    askFor(orderOf(usual))
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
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
          <FlashWarning
            moments={stands ? moments : []}
            turn={turn}
            film={shown}
            shape={shape}
            formats={all.length}
            onShow={(each, frame) => {
              setOpen(false)
              setTurn(turn + 1)
              choose(each)
              film.scrub(frame)
            }}
            onAsk={(text) => {
              setOpen(false)
              ask(text)
            }}
          />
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
              <Button key="stop" type="button" variant="outline" size="dense-dialog" onClick={isOpening ? drop : stop}>
                {words.stop}
              </Button>
            ) : (
              <Button
                key="make"
                type="button"
                variant={isAgain || isTooLarge ? "ghost" : "default"}
                size="dense-dialog"
                onClick={() => askFor(orderOf(wish.size))}
              >
                {isAgain ? filmShapeCopy.makeAgain : every ? filmShapeCopy.make : words.make}
              </Button>
            )}
            {isTooLarge ? (
              <Button key="smaller" type="button" size="dense-dialog" onClick={makeSmaller}>
                {words.smaller}
              </Button>
            ) : null}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
