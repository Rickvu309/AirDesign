import { exportBaseName } from "@airdesign/catalog"
import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { useOpenProduct } from "@/lib/open-product"
import { type Making, useFilmExport, type VideoSize, videoSizes } from "./film-export"
import type { FilmPlayer } from "./use-film-player"

const words = filmCopy.export

function Sizes({ size, onSize }: { readonly size: VideoSize; readonly onSize: (size: VideoSize) => void }) {
  const label = useId()
  return (
    <div className="flex items-center gap-4">
      <span id={label} className="text-[length:var(--type-dense)] text-muted-foreground">
        {words.size}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={label}
        className="grid flex-1 grid-cols-3 gap-1 rounded-[var(--shape-card)] bg-canvas p-1"
      >
        {videoSizes.map((each) => (
          <Button
            key={each}
            type="button"
            variant="choice"
            size="choice"
            role="radio"
            aria-checked={each === size}
            onClick={() => onSize(each)}
          >
            {words.sizes[each]}
          </Button>
        ))}
      </div>
    </div>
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
  seconds,
  onBusy,
  say,
}: {
  readonly film: FilmPlayer
  readonly name: string
  readonly seconds: number
  readonly onBusy: (busy: boolean) => void
  readonly say: (text: string) => void
}) {
  const product = useOpenProduct()
  const [size, setSize] = useState<VideoSize>(1080)
  const { making, make, stop } = useFilmExport(film.player)
  const { kind } = making
  const latest = useRef({ onBusy, say })
  useEffect(() => {
    latest.current = { onBusy, say }
  })
  useEffect(() => {
    latest.current.onBusy(kind === "making")
    if (kind === "made") latest.current.say(words.made)
    if (kind === "failed") toast.refusal(words.failed)
  }, [kind])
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
          {making.kind === "making" ? <Progress making={making} /> : <Sizes size={size} onSize={setSize} />}
          {making.kind === "failed" ? (
            <p className="text-[length:var(--type-dense)] text-danger-text">{words.failed}</p>
          ) : (
            <p className="text-[length:var(--type-dense)] text-pretty text-muted-foreground">
              {making.kind === "making" ? words.working : making.kind === "made" ? words.made : words.about(seconds)}
            </p>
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
                onClick={() => void make(size, `${exportBaseName(name, product)}.mp4`)}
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
