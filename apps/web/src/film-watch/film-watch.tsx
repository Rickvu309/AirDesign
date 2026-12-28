import type * as doom from "@airdesign/doom"
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { filmCopy } from "@/copy/film-copy"
import { FirstPicture } from "@/film-first/first-picture"
import { useFirstInPlayer } from "@/film-first/use-first-picture"
import { useLostTypefaces } from "@/film-first/use-lost-typefaces"
import { filmMedia } from "@/film-read/film-media"
import { type AnyFilm, filmOf } from "@/film-read/read-film"
import { cn } from "@/lib/class-names"
import { composing, typing } from "@/lib/composing"
import type { LiveView } from "@/lib/doom-slice"
import { gestureFor } from "@/lib/gestures"
import { useWatchedValue } from "@/lib/watched"
import { EdgeBands } from "./edge-bands"
import { FilmSheet } from "./film-sheet"
import { frameAt, lengthOf, shotAt, startOf, stillAt, timeShown } from "./film-time"
import { FilmTrouble, Told } from "./film-told"
import { SeekLine } from "./seek-line"
import { servedFiles } from "./served-files"
import { groundOf } from "./shot-ground"
import { type FilmFiles, useFilmPlayer, type WatchPlayer } from "./use-film-player"
import { useFilmRead } from "./use-film-read"

const roomForButton = 560

const asMade = (view: doom.Doom) => view

export type WatchProps = {
  readonly client: LiveView
  readonly from: { readonly deck: string } | { readonly urlOf: (asset: string) => string | undefined }
  readonly width: number
  readonly ratio: number
  readonly bleed?: boolean
  readonly over?: ReactNode
  readonly onRuns?: (runs: boolean) => void
  readonly shot?: string | null
  readonly onShot?: (shot: doom.NodeId) => void
  readonly onPlayer?: (player: WatchPlayer | null) => void
  readonly empty?: ReactNode
}

function useFiles(from: WatchProps["from"]): FilmFiles {
  const latest = useRef(from)
  useEffect(() => {
    latest.current = from
  })
  const deck = "deck" in from ? from.deck : null
  return useMemo(
    () =>
      deck === null
        ? servedFiles((asset) => ("urlOf" in latest.current ? latest.current.urlOf(asset) : undefined))
        : filmMedia(deck),
    [deck],
  )
}

async function calmFrame(film: AnyFilm): Promise<number> {
  const { momentIn } = await import("@airdesign/film/layers")
  const moment = momentIn(film.shots.flatMap((shot) => ("layers" in shot && shot.skipped !== true ? [shot] : [])))
  return (moment && frameAt(film, { shot: moment.shot, beats: moment.beat })) ?? 0
}

function Stage({
  width,
  height,
  bleed,
  children,
}: {
  readonly width: number
  readonly height: number
  readonly bleed: boolean
  readonly children: ReactNode
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[var(--shape-card)] bg-white shadow-[0_0_0_1px_var(--black-7),0_1px_2px_var(--black-3),0_12px_32px_var(--black-4)]",
        bleed &&
          "max-sm:rounded-none max-sm:shadow-none [@media(max-height:479.98px)]:rounded-none [@media(max-height:479.98px)]:shadow-none",
      )}
      style={{ width, height }}
    >
      {children}
    </div>
  )
}

export function FilmWatch({
  client,
  from,
  width,
  ratio,
  bleed = false,
  over,
  onRuns,
  shot = null,
  onShot,
  onPlayer,
  empty,
}: WatchProps) {
  const files = useFiles(from)
  const { read, opening, failed, retry } = useFilmRead(client)
  const film = useMemo(() => (opening || failed ? null : filmOf(read)), [read, opening, failed])
  const player = useFilmPlayer(files, film)
  useLostTypefaces(client, { read, opening, seen: asMade })
  const [calm, setCalm] = useState<{ readonly film: AnyFilm; readonly frame: number } | null>(null)
  const [begun, setBegun] = useState(false)
  const [keyed, setKeyed] = useState(false)
  const resumes = useRef(false)
  const sought = useRef(0)
  const section = useRef<HTMLElement>(null)
  const small = useRef<HTMLButtonElement>(null)
  const follows = useRef(false)
  const at = useWatchedValue(player.frame)
  const playing = useWatchedValue(player.playing)
  const { player: opened, scrub, toggle, trouble, drawn, watching } = player
  const { arrive, airaTurn, follow, forget, land, show, stays } = player
  const hands = useMemo(
    () => ({ arrive, airaTurn, follow, forget, land, show, stays, watching }),
    [arrive, airaTurn, follow, forget, land, show, stays, watching],
  )
  useEffect(() => {
    onPlayer?.({ player: opened, trouble, drawn, hands })
    return () => onPlayer?.(null)
  }, [opened, trouble, drawn, hands, onPlayer])
  useEffect(() => {
    if (opened === null) return
    const hear = () => opened.loud(watching.get() ? 1 : 0)
    hear()
    return watching.subscribe(hear)
  }, [opened, watching])
  if (playing && !begun) setBegun(true)
  const first = useFirstInPlayer(client, player, {
    still: useMemo(
      () => (film === null || calm?.film !== film || read.waits ? null : stillAt(film, calm.frame)),
      [film, calm, read.waits],
    ),
    rests: !begun && !playing,
    acted: begun,
  })
  const height = Math.round(width / ratio)
  const frame = begun ? at : 0
  const last = film === null ? 0 : lengthOf(film) - 1
  const ended = begun && !playing && at >= last

  useEffect(() => {
    if (opened === null || film === null || begun) return
    let left = false
    void calmFrame(film)
      .catch(() => 0)
      .then((at) => {
        if (left) return
        if (!player.playing.get()) opened.seek(at)
        setCalm({ film, frame: at })
      })
    return () => {
      left = true
    }
  }, [opened, film, begun, player.playing])

  const press = () => {
    if (opened === null) return
    follows.current = !begun && document.activeElement?.matches("[data-film-begin]") === true
    if (!begun) player.frame.set(0)
    setBegun(true)
    toggle(begun ? undefined : 0)
  }
  const seek = (to: number) => {
    setBegun(true)
    sought.current = to
    scrub(to)
  }

  useLayoutEffect(() => {
    if (begun && follows.current) small.current?.focus()
  }, [begun])

  const told = useRef<string | null>(null)
  useEffect(() => {
    if (film === null || !begun) return
    const now = read.cuts[shotAt(film, player.frame.get())]?.slide
    if (now === undefined || now === told.current) return
    told.current = now
    onShot?.(now)
  }, [at, film, begun, read.cuts, player.frame, onShot])
  const asked = useRef<string | null>(null)
  useEffect(() => {
    if (film === null || opened === null || shot === asked.current) return
    asked.current = shot
    const index = read.cuts.findIndex(({ slide }) => slide === shot)
    if (shot === told.current || index === -1) return
    told.current = shot
    if (index === 0 && !begun) return
    setBegun(true)
    scrub(startOf(film, index))
  }, [shot, film, opened, read.cuts, begun, scrub])

  const latest = useRef(press)
  useEffect(() => {
    latest.current = press
  })
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.repeat || composing(event) || typing(event.target) || gestureFor(event, "film") !== "film-play") return
      const { target } = event
      if (event.defaultPrevented || !(target instanceof Element) || target.closest("button, a") !== null) return
      if (!target.contains(section.current) && section.current?.contains(target) !== true) return
      event.preventDefault()
      latest.current()
    }
    window.addEventListener("keydown", down)
    return () => window.removeEventListener("keydown", down)
  }, [])

  useEffect(() => {
    onRuns?.(playing)
  }, [playing, onRuns])

  const lost = player.trouble === "browser" || player.trouble === "closed"
  const named =
    over === undefined || (film !== null && !lost) ? null : (
      <div className="absolute inset-x-0 bottom-0 p-4">{over}</div>
    )
  if (film === null && empty !== undefined && !opening && !failed) return empty
  const fills = over !== undefined
  if (film === null) {
    const stage = (
      <Stage width={width} height={height} bleed={bleed}>
        {opening ? <div aria-busy="true" className="size-full" /> : null}
        {opening && first !== null ? <FirstPicture address={first.address} className="inset-0 size-full" /> : null}
        {failed ? <Told words={filmCopy.closed} onRetry={retry} /> : null}
        {!opening && !failed ? <Told words={filmCopy.empty} /> : null}
        {named}
      </Stage>
    )
    if (!opening || fills) return stage
    return (
      <div style={{ width }}>
        {stage}
        <div className="mt-2 h-11" />
      </div>
    )
  }
  const roomy = fills || width >= roomForButton
  const label = playing ? filmCopy.pause : ended ? filmCopy.watch.again : filmCopy.play
  const begin =
    lost || begun || !roomy ? null : (
      <div
        className={cn(
          fills ? "mb-3 w-fit" : "absolute bottom-5 left-5",
          opened === null && "motion-safe:animate-pulse",
        )}
      >
        <Button
          type="button"
          variant="play"
          size="icon"
          aria-label={label}
          aria-busy={opened === null}
          disabled={opened === null}
          data-film-begin
          className="size-16"
          onClick={press}
        >
          <EditorIcon name="play" size={22} />
        </Button>
      </div>
    )
  const bar = lost ? null : (
    <div className={cn("flex h-11 items-center gap-3", !fills && "mt-2", !fills && bleed && "max-sm:px-4")}>
      {begun || !roomy ? (
        <Button
          ref={small}
          type="button"
          variant="play"
          size="icon"
          className="size-9"
          aria-label={label}
          disabled={opened === null}
          data-film-begin={begun ? undefined : ""}
          onClick={press}
        >
          <EditorIcon name={playing ? "pause" : "play"} size={14} />
        </Button>
      ) : null}
      <SeekLine
        film={film}
        frame={frame}
        disabled={opened === null}
        onHold={() => {
          resumes.current = player.watching.get()
        }}
        onSeek={seek}
        onRelease={() => {
          if (resumes.current && sought.current < last) toggle()
          resumes.current = false
        }}
      />
      <span className="shrink-0 text-[length:var(--type-dense)] tabular-nums" data-film-clock>
        <span className="font-medium">{timeShown(frame, film.fps)}</span>
        <span className="opacity-60"> / {timeShown(lengthOf(film), film.fps)}</span>
      </span>
    </div>
  )
  return (
    <section
      ref={section}
      aria-label={filmCopy.stage}
      data-film-watch
      className={cn("relative", fills && "flex h-dvh w-full items-center justify-center")}
      style={fills ? undefined : { width }}
    >
      {fills ? <EdgeBands film={player} sides={width < document.documentElement.clientWidth - 1} /> : null}
      <Stage width={width} height={height} bleed={bleed}>
        <div className="size-full cursor-pointer" onClick={press} data-film-press>
          <FilmSheet film={player} ground={groundOf(film.shots[0])} width={width} height={height} />
          {first === null ? null : <FirstPicture address={first.address} className="inset-0 size-full" />}
        </div>
        {fills ? null : begin}
        <FilmTrouble film={player} under={fills} />
        {named}
      </Stage>
      {lost ? null : (
        <div
          data-film-over={fills ? "" : undefined}
          className={cn(
            fills &&
              "pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent pt-24 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] text-white motion-safe:transition-opacity motion-safe:duration-200",
            fills && (playing && !keyed ? "opacity-0" : "*:pointer-events-auto"),
          )}
          onFocus={({ target }) => setKeyed(target.matches(":focus-visible"))}
          onKeyDownCapture={() => setKeyed(true)}
          onBlur={() => setKeyed(false)}
        >
          {fills ? begin : null}
          {over}
          {bar}
        </div>
      )}
    </section>
  )
}
