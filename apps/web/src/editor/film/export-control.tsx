import { exportBaseName } from "@airdesign/catalog"
import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { useOpenProduct } from "@/lib/open-product"
import { type Making, useExportTime, useFilmExport, type VideoWish, videoQualities, videoSizes } from "./film-export"
import { useWatchedValue } from "@/lib/watched"
import { clockShown } from "@/film-watch/film-time"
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

function Time({ film, wish }: { readonly film: FilmPlayer; readonly wish: VideoWish }) {
  const time = useExportTime(film.player, wish, useWatchedValue(film.drawn))
  return (
    <p className="flex min-h-6 items-center gap-4 text-[length:var(--type-dense)] text-muted-foreground">
      <span className="w-14 shrink-0">{words.time}</span>
      <span className="tabular-nums">{words.takes(film.trouble === null ? time : "unknown")}</span>
    </p>
  )
}

function Progress({ making }: { readonly making: Extract<Making, { kind: "making" }> }) {
  const percent = Math.floor(making.share * 100)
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
    </div>
  )
}

export function ExportControl({
  film,
  name,
  frames,
  fps,
  onBusy,
  say,
}: {
  readonly film: FilmPlayer
  readonly name: string
  readonly frames: number
  readonly fps: number
  readonly onBusy: (busy: boolean) => void
  readonly say: (text: string) => void
}) {
  const product = useOpenProduct()
  const [wish, setWish] = useState<VideoWish>({ size: 1080, quality: "best" })
  const { making, make, stop } = useFilmExport(film.player)
  const { kind } = making
  const harm =
    making.kind === "made" && making.flashes.length > 0
      ? words.flashes(making.flashes.map(({ from, to }) => [clockShown(from, fps), clockShown(to, fps)]))
      : null
  const latest = useRef({ onBusy, say })
  useEffect(() => {
    latest.current = { onBusy, say }
  })
  useEffect(() => {
    latest.current.onBusy(kind === "making")
    if (kind === "made") latest.current.say(words.made)
    if (kind === "failed") toast.refusal(words.failed)
    if (harm !== null) toast.refusal(harm)
  }, [kind, harm])
  useEffect(() => () => latest.current.onBusy(false), [])
  const percent = making.kind === "making" ? words.percent(Math.floor(making.share * 100)) : null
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
              <Time film={film} wish={wish} />
            </div>
          )}
          {making.kind === "failed" ? (
            <p className="text-[length:var(--type-dense)] text-danger-text">{words.failed}</p>
          ) : (
            <p className="text-[length:var(--type-dense)] text-pretty text-muted-foreground">
              {making.kind === "making"
                ? words.working
                : making.kind === "made"
                  ? words.made
                  : words.about(frames / fps, wish.quality)}
            </p>
          )}
          {harm === null ? null : (
            <p className="text-[length:var(--type-dense)] text-pretty text-danger-text">{harm}</p>
          )}
          <div className="flex justify-end gap-2">
            {making.kind === "made" ? (
              <Button type="button" variant="outline" size="dense-dialog" onClick={making.save}>
                {words.again}
              </Button>
            ) : null}
            {making.kind === "making" ? (
              <Button key="stop" type="button" variant="outline" size="dense-dialog" onClick={stop}>
                {words.stop}
              </Button>
            ) : (
              <Button
                key="make"
                type="button"
                size="dense-dialog"
                onClick={() => void make(wish, `${exportBaseName(name, product)}.mp4`)}
              >
                {words.make}
              </Button>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
