import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import type { SlidePicture } from "@/aira/aira-deck-panel"
import type { AiraNow, AiraRemote } from "@/aira/aira-remote"
import { useSmallFirstUrls } from "@/editing/use-asset-urls"
import { useEditingNow } from "@/editing/use-editing-now"
import { FilmShare } from "@/editor/film-share"
import { FilmStart, FilmTalk } from "@/editor/film-talk"
import { filmOf } from "@/film-read/read-film"
import type { WatchPlayer } from "@/film-watch/use-film-player"
import { useFilmRead } from "@/film-watch/use-film-read"
import { WatchedFilm } from "@/film-watch/watched-film"
import { cn } from "@/lib/class-names"
import { fitWidth, phoneSpace, useRoom } from "./view-slide"

const playBar = 52

const sent = { coming: [], recorded: [] }
const noStop = () => undefined

const watching = "calc(100dvh - 18.5rem)"
const typing = "min(45dvh, calc(100dvh - 24rem))"

const fieldOf = (target: EventTarget | null) => (target instanceof HTMLTextAreaElement ? target : null)

function leaveSentField() {
  const field = fieldOf(document.activeElement)
  if (field?.value === "") field.blur()
}

const tapEnds = 100

function useWriting(): boolean {
  const [writes, setWrites] = useState(false)
  useEffect(() => {
    let isPressed = false
    let later: number | undefined
    const settle = () => {
      window.clearTimeout(later)
      later = window.setTimeout(() => {
        if (!isPressed) setWrites(fieldOf(document.activeElement) !== null)
      }, tapEnds)
    }
    const press = () => {
      isPressed = true
    }
    const lift = () => {
      isPressed = false
      settle()
    }
    const enter = ({ target }: FocusEvent) => {
      if (fieldOf(target) !== null) setWrites(true)
    }
    const heard = [
      ["pointerdown", press],
      ["pointerup", lift],
      ["pointercancel", lift],
      ["focusin", enter],
      ["focusout", settle],
    ] as const
    for (const [kind, hear] of heard) document.addEventListener(kind, hear as EventListener, true)
    return () => {
      for (const [kind, hear] of heard) document.removeEventListener(kind, hear as EventListener, true)
      window.clearTimeout(later)
    }
  }, [])
  return writes
}

export function PhoneFilm({
  client,
  chosen,
  onChoose,
  Slide,
  head,
  onBusy,
  now = Date.now,
}: {
  readonly client: DoomDeck
  readonly chosen: string | null
  readonly onChoose: (shot: doom.NodeId) => void
  readonly Slide: SlidePicture
  readonly head: HTMLElement | null
  readonly onBusy: (busy: boolean) => void
  readonly now?: () => number
}) {
  const view = useSyncExternalStore(client.subscribe, client.view)
  const { read, layers, opening, failed } = useFilmRead(client)
  const [working, setWorking] = useState(false)
  const [talk, setTalk] = useState<AiraNow | null>(null)
  const [sending, setSending] = useState(false)
  const [player, setPlayer] = useState<WatchPlayer | null>(null)
  const [saving, setSaving] = useState(false)
  const remote = useRef<AiraRemote | null>(null)
  const writes = useWriting()
  useEffect(() => onBusy(working || sending || saving), [working, sending, saving, onBusy])
  useEffect(() => {
    if (working) leaveSentField()
  }, [working])
  const editingRuns = useEditingNow(client, now)
  const [stage, room] = useRoom("aira")
  const { size } = doom.deckOf(view)
  const { assetUrl } = useSmallFirstUrls(client.deck, view, undefined)
  const shots = useMemo(() => read.cuts.map(({ slide }) => slide), [read.cuts])
  const film = useMemo(() => (opening || failed ? null : filmOf(read)), [read, opening, failed])
  const blank = !opening && !failed && film === null
  const edits = client.role() !== "can-view"
  const starting = blank && edits && (talk === null || (talk.count === 0 && talk.closed !== true))
  const width = room === null ? 0 : fitWidth(room, size, 0, 16 + playBar)
  const hands = player?.hands
  const shown = useMemo(
    () => (hands === undefined ? null : { player: hands, layers, busy: saving }),
    [hands, layers, saving],
  )
  return (
    <>
      {head === null || film === null || !edits
        ? null
        : createPortal(
            <FilmShare
              client={client}
              film={player}
              shown={film}
              shape={doom.shapeOf(size)}
              onBusy={setSaving}
              onAsk={(text) => remote.current?.write(text)}
            />,
            head,
          )}
      <div className={cn("shrink-0 bg-canvas pb-3", phoneSpace, starting && "hidden")} data-phone-film>
        <main
          ref={stage}
          className="flex items-end justify-center"
          style={{
            height: `max(9rem, min(calc((100vw - 2rem) * ${String(size.h / size.w)} + 4.25rem), ${writes ? typing : watching}))`,
          }}
        >
          <WatchedFilm
            client={client}
            from={{ deck: client.deck }}
            width={starting ? 1 : width}
            ratio={size.w / size.h}
            shot={chosen}
            onShot={onChoose}
            onPlayer={setPlayer}
            empty={
              starting ? null : (
                <FilmStart
                  deck={client.deck}
                  wide={read.wide}
                  photos={sent}
                  working={working}
                  talk={talk}
                  small
                  onStop={noStop}
                />
              )
            }
          />
        </main>
      </div>
      <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]" data-phone-aira>
        <div className="mx-auto flex min-h-0 w-full max-w-150 flex-1 flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
          <FilmTalk
            client={client}
            Slide={Slide}
            assetUrl={assetUrl}
            editingRuns={editingRuns}
            wide={read.wide}
            shots={shots}
            starting={starting}
            blank={blank}
            shown={shown}
            onShot={onChoose}
            onWorking={setWorking}
            onNow={setTalk}
            onSending={setSending}
            remote={remote}
          />
        </div>
      </div>
    </>
  )
}
