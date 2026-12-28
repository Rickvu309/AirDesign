import { exportBaseName } from "@airdesign/catalog"
import { deckName, type FilmShape, sameValue } from "@airdesign/doom"
import type { OpenFilm } from "@airdesign/film"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Announcer } from "@/components/ui/announcer"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { filmShapeCopy } from "@/copy/film-shape-copy"
import { templateCopy } from "@/copy/template-copy"
import { ShareControl } from "@/export/share-control"
import type { AnyFilm } from "@/film-read/read-film"
import { lengthOf } from "@/film-watch/film-time"
import type { WatchPlayer } from "@/film-watch/use-film-player"
import { cn } from "@/lib/class-names"
import { useDoomSlice } from "@/lib/doom-slice"
import { useOpenProduct } from "@/lib/open-product"
import { type Watched, watchedValue, useWatchedValue } from "@/lib/watched"
import type { EditorClient } from "../deck-session/index"
import { leftSaid, shareSaid, useExportTime, useFilmExport } from "./film-export"
import { filmOnceWhole } from "./film-formats"
import { momentsOf } from "./flash-warning"
import { changedMind, videoSender } from "./send-video"

const words = filmCopy.export
const size = 1080
const undrawn = watchedValue(0)
const round = "size-12 touch-manipulation rounded-full [-webkit-tap-highlight-color:transparent]"

function useScreenAwake(awake: boolean) {
  useEffect(() => {
    if (!awake || !("wakeLock" in navigator)) return
    let left = false
    let lock: WakeLockSentinel | undefined
    const ask = () => {
      if (document.visibilityState !== "visible") return
      navigator.wakeLock.request("screen").then(
        (given) => {
          if (left) void given.release()
          else lock = given
        },
        () => undefined,
      )
    }
    ask()
    document.addEventListener("visibilitychange", ask)
    return () => {
      left = true
      document.removeEventListener("visibilitychange", ask)
      void lock?.release()
    }
  }, [awake])
}

function Ready({ player, drawn, film }: { player: OpenFilm; drawn: Watched<number>; film: AnyFilm }) {
  const time = useExportTime(player, size, useWatchedValue(drawn))
  return <Said>{words.about(lengthOf(film) / film.fps, time)}</Said>
}

function Said({ harm = false, children }: { readonly harm?: boolean; readonly children: ReactNode }) {
  return (
    <p
      className={cn(
        "text-pretty text-[length:var(--type-caption)] leading-[1.45]",
        harm ? "text-danger-text" : "text-muted-foreground",
      )}
    >
      {children}
    </p>
  )
}

export function FilmShare({
  client,
  film,
  shown,
  shape,
  onBusy,
}: {
  readonly client: EditorClient
  readonly film: WatchPlayer | null
  readonly shown: AnyFilm
  readonly shape: FilmShape
  readonly onBusy: (busy: boolean) => void
}) {
  const name = useDoomSlice(client, deckName)
  const product = useOpenProduct()
  const player = film?.player ?? null
  const { making, make, stop } = useFilmExport(player)
  const { kind } = making
  const busy = kind === "making"
  const [open, setOpen] = useState(false)
  const [lost, setLost] = useState<readonly string[]>([])
  const [taken, setTaken] = useState<AnyFilm | null>(null)
  const same = useMemo(() => taken === shown || sameValue(taken, shown), [taken, shown])
  const saved = kind === "made" && same ? making.saves[0] : undefined
  const flashes = saved !== undefined && kind === "made" ? momentsOf(making.flashes).length : 0
  const send = saved === undefined ? null : videoSender(saved.file)
  const cannot = film?.trouble === "browser"
  const news =
    kind === "failed"
      ? making.isBlack === true
        ? words.phone.black
        : words.phone.failed
      : kind !== "made"
        ? null
        : saved === undefined
          ? words.phone.older
          : words.phone.made(send !== null)
  const harm = flashes === 0 ? null : filmShapeCopy.flashes(flashes)
  const latest = useRef({ onBusy, unseen: [news, harm] })
  useEffect(() => {
    latest.current = { onBusy, unseen: open ? [] : [news, harm] }
  })
  useEffect(() => {
    latest.current.onBusy(busy)
    for (const text of latest.current.unseen) if (text !== null) toast.refusal(text)
  }, [busy])
  useEffect(() => () => latest.current.onBusy(false), [])
  useScreenAwake(busy)
  const start = () => {
    setTaken(shown)
    setLost([])
    void make(size, async (live, waits) => {
      const whole = await filmOnceWhole(client.view(), shape, (names) => waits({ for: "typeface", names }))
      if (live()) setLost(whole?.lost ?? [])
      return [{ shape, name: `${exportBaseName(name, product)}.mp4`, ...(whole === null ? {} : { film: whole.film }) }]
    })
  }
  const percent = busy ? shareSaid(making) : null
  return (
    <ShareControl
      client={client}
      deck={client.deck}
      name={name}
      live
      start={{}}
      onOpen={setOpen}
      look={{
        variant: "ghost",
        size: "icon",
        className: round,
        "aria-label": percent === null ? templateCopy.share : `${templateCopy.share}. ${words.done(percent)}`,
        children:
          percent === null ? <EditorIcon name="upload" size={22} /> : <span className="tabular-nums">{percent}</span>,
      }}
      more={
        <section aria-label={words.phone.title} className="flex flex-col gap-3 px-5 pt-4 pb-2">
          {cannot ? (
            <Said>{words.phone.cannot}</Said>
          ) : busy ? (
            <Said>
              <span className="tabular-nums">{leftSaid(making)}</span>
              {making.share === 0 || making.waits !== undefined ? " " : ". "}
              {words.phone.working}
            </Said>
          ) : news !== null ? (
            <Said harm={kind === "failed"}>{news}</Said>
          ) : player === null ? null : (
            <Ready player={player} drawn={film?.drawn ?? undrawn} film={shown} />
          )}
          {harm === null ? null : <Said harm>{harm}</Said>}
          {lost.length === 0 || kind === "idle" ? null : <Said harm>{filmCopy.lostTypeface(lost)}</Said>}
          <Announcer message={news === null ? null : { text: [news, harm ?? ""].join(" ").trim(), odd: false }} />
          {cannot ? null : (
            <div className="flex gap-2 *:h-12 *:flex-1">
              <Button
                type="button"
                variant={busy || saved !== undefined ? "outline-field" : "signature"}
                size="dialog-press"
                disabled={player === null}
                onClick={({ detail }) => {
                  if (detail > 1) return
                  if (busy) stop()
                  else if (saved === undefined) start()
                  else saved.save()
                }}
              >
                <span className="tabular-nums">
                  {percent !== null
                    ? words.phone.stop(percent)
                    : busy
                      ? words.stop
                      : saved === undefined
                        ? words.phone.save
                        : words.again}
                </span>
              </Button>
              {send === null ? null : (
                <Button
                  type="button"
                  variant="signature"
                  size="dialog-press"
                  onClick={() => {
                    send().catch((reason: unknown) => {
                      if (!changedMind(reason)) toast.refusal(words.phone.unsent)
                    })
                  }}
                >
                  {words.phone.send}
                </Button>
              )}
            </div>
          )}
        </section>
      }
    />
  )
}
