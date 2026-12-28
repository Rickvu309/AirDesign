import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import type { SlidePicture } from "@/aira/aira-deck-panel"
import type { AiraNow } from "@/aira/aira-remote"
import { filmCopy } from "@/copy/film-copy"
import { useSmallFirstUrls } from "@/editing/use-asset-urls"
import { useEditingNow } from "@/editing/use-editing-now"
import { FilmTalk } from "@/editor/film-talk"
import { filmOf } from "@/film-read/read-film"
import { useFilmRead } from "@/film-watch/use-film-read"
import { WatchedFilm } from "@/film-watch/watched-film"
import { cn } from "@/lib/class-names"
import { fitWidth, phoneSpace, useRoom } from "./view-slide"

const playBar = 52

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
    const heard = new AbortController()
    const { signal } = heard
    document.addEventListener("pointerdown", press, { signal, capture: true })
    document.addEventListener("pointerup", lift, { signal, capture: true })
    document.addEventListener("pointercancel", lift, { signal, capture: true })
    document.addEventListener("focusin", enter, { signal, capture: true })
    document.addEventListener("focusout", settle, { signal, capture: true })
    return () => {
      heard.abort()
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
  onBusy,
  now = Date.now,
}: {
  readonly client: DoomDeck
  readonly chosen: string | null
  readonly onChoose: (shot: doom.NodeId) => void
  readonly Slide: SlidePicture
  readonly onBusy: (busy: boolean) => void
  readonly now?: () => number
}) {
  const view = useSyncExternalStore(client.subscribe, client.view)
  const { read, opening, failed } = useFilmRead(client)
  const [working, setWorking] = useState(false)
  const [talk, setTalk] = useState<AiraNow | null>(null)
  const [sending, setSending] = useState(false)
  const writes = useWriting()
  useEffect(() => onBusy(working || sending), [working, sending, onBusy])
  useEffect(() => {
    if (working) leaveSentField()
  }, [working])
  const editingRuns = useEditingNow(client, now)
  const [stage, room] = useRoom("aira")
  const { size } = doom.deckOf(view)
  const { assetUrl } = useSmallFirstUrls(client.deck, view, undefined)
  const shots = useMemo(() => read.cuts.map(({ slide }) => slide), [read.cuts])
  const blank = !opening && !failed && filmOf(read) === null
  const starting =
    blank && client.role() !== "can-view" && (talk === null || (talk.count === 0 && talk.closed !== true))
  const width = room === null ? 0 : fitWidth(room, size, 0, 16 + playBar)
  const words = filmCopy.start
  return (
    <>
      <div className={cn("shrink-0 bg-canvas pb-3", phoneSpace, starting && "hidden")} data-phone-film>
        <main
          ref={stage}
          className="flex items-end justify-center"
          style={{
            height: `max(9rem, min(calc((100vw - 2rem) * ${String(size.h / size.w)} + 4.25rem), ${writes ? typing : watching}))`,
          }}
        >
          {blank ? (
            <div role="status" className="flex flex-col gap-1 self-center text-center text-balance">
              <p className="font-medium">{working ? words.working : words.none}</p>
              <p className="text-sm text-muted-foreground">{working ? words.lands : words.ask}</p>
            </div>
          ) : (
            <WatchedFilm
              client={client}
              from={{ deck: client.deck }}
              width={width}
              ratio={size.w / size.h}
              shot={chosen}
              onShot={onChoose}
            />
          )}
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
            onShot={onChoose}
            onWorking={setWorking}
            onNow={setTalk}
            onSending={setSending}
          />
        </div>
      </div>
    </>
  )
}
