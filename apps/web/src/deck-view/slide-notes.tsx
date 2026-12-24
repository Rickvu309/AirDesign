import * as doom from "@airdesign/doom"
import { useDoomSlide } from "@airdesign/render"
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Input } from "@/components/ui/input"
import { slideNotesCopy } from "@/copy/slide-notes-copy"
import { aroundPlaced, geometryOf, type Bounds } from "@/editing/slide-geometry"
import { composing } from "@/lib/composing"
import { noteMessage, unsent, waitingNotes, wordsLimit, type Reviewed, type SlideNote } from "./note-message"
import type { Room } from "./view-slide"
import "./slide-notes.css"

export type Review = {
  readonly reviewed: Reviewed
  readonly setReviewed: Dispatch<SetStateAction<Reviewed>>
  readonly say: (text: string) => Promise<boolean>
  readonly held: boolean | undefined
}

const labelLimit = 40

const cardSize = { width: 292, height: 142 } as const

const clear = { edge: 10, top: 60, layer: 12, shift: 18, narrow: 520 } as const

const pinStep = 30

const nowhere: Bounds = { left: 0, top: 0, right: 0, bottom: 0 }

type Spot = { readonly x: number; readonly y: number }

function freeSpot(wanted: Spot, taken: readonly Spot[], paper: Room): Spot {
  const start = { x: within(wanted.x, 12, paper.width - 12), y: within(wanted.y, 12, paper.height - 12) }
  const free = ({ x, y }: Spot) =>
    taken.every((each) => Math.abs(each.x - x) >= pinStep || Math.abs(each.y - y) >= pinStep)
  for (let y = start.y; y <= paper.height - 12; y += pinStep) {
    for (let x = start.x; x >= 12; x -= pinStep) if (free({ x, y })) return { x, y }
    for (let x = start.x + pinStep; x <= paper.width - 12; x += pinStep) if (free({ x, y })) return { x, y }
  }
  return start
}

const sameLayers = (some: readonly doom.NodeId[], others: readonly doom.NodeId[]) => some.join() === others.join()

const within = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high))

function cardPlace(around: Bounds, scale: number, room: Room, paper: Room) {
  const from = { x: (room.width - paper.width) / 2, y: (room.height - paper.height) / 2 + clear.shift }
  const width = Math.min(cardSize.width, room.width - clear.edge * 2)
  const lowest = room.height - cardSize.height - clear.edge
  const below = from.y + around.bottom * scale + clear.layer
  const above = from.y + around.top * scale - cardSize.height - clear.layer
  const narrow = room.width < clear.narrow
  const top = narrow ? from.y + paper.height + clear.edge : below <= lowest || above < clear.top ? below : above
  const left = narrow ? clear.edge : from.x + around.left * scale
  return {
    width: narrow ? room.width - clear.edge * 2 : width,
    left: within(left, clear.edge, room.width - width - clear.edge) - from.x,
    top: Math.max(clear.top, Math.min(top, lowest)) - from.y,
  }
}

const joined = (words: string, ask: string) =>
  words === "" ? ask : `${words}${/\p{P}$/u.test(words) ? "" : "."} ${ask}`

function NoteWords({
  name,
  words,
  quick,
  onWrite,
  onDone,
}: {
  readonly name: string
  readonly words: string
  readonly quick: readonly string[]
  readonly onWrite: (words: string) => void
  readonly onDone: () => void
}) {
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composing(event) || event.key === "Escape") return
    event.stopPropagation()
    if (event.key === "Enter") onDone()
  }
  return (
    <>
      <Input
        variant="embedded"
        className="h-9"
        aria-label={`${slideNotesCopy.words}, ${name}`}
        placeholder={slideNotesCopy.ask}
        maxLength={wordsLimit}
        autoComplete="off"
        autoFocus={window.matchMedia("(pointer: fine)").matches}
        value={words}
        onChange={(event) => onWrite(event.currentTarget.value)}
        onKeyDown={onKey}
      />
      <div className="deck-view-note-quick">
        {quick.map((each) => (
          <Button
            key={each}
            variant="ghost"
            size="sm"
            onClick={() => {
              onWrite(joined(words.trim(), each))
              onDone()
            }}
          >
            {each}
          </Button>
        ))}
      </div>
    </>
  )
}

export function SlideNotes({
  view,
  slide,
  room,
  width,
  layers,
  pick,
  review: { reviewed, setReviewed },
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly room: Room
  readonly width: number
  readonly layers: readonly doom.NodeId[]
  readonly pick: (layers: readonly doom.NodeId[]) => void
  readonly review: Review
}) {
  const { notes } = reviewed
  const [open, setOpen] = useState<{ readonly id: number; readonly from: "pin" | "layers" } | null>(null)
  const painted = useDoomSlide(view, slide)
  const geometry = useMemo(() => geometryOf(painted.nodes ?? []), [painted.nodes])
  const { size } = doom.deckOf(view)
  const scale = width / size.w
  const paper = { width, height: (width * size.h) / size.w }
  const around = (ids: readonly doom.NodeId[]) => aroundPlaced(ids.flatMap((id) => geometry.byId.get(id) ?? []))
  const wordsOf = (id: doom.NodeId) => doom.propOf(view.nodes.get(id), "text")?.chars.trim() ?? ""
  const labelOf = (id: doom.NodeId) =>
    doom.propOf(view.nodes.get(id), "name")?.trim() || wordsOf(id).slice(0, labelLimit) || slideNotesCopy.layer
  const waiting = waitingNotes(
    doom.slidesOf(view).map(({ id }) => id),
    notes,
  )
  const gone = (note: SlideNote) => note.layers.every((id) => doom.slideOf(view, id) !== slide)
  const opened = notes.find(
    (note) =>
      note.id === open?.id &&
      note.slide === slide &&
      (layers.length > 0
        ? open.from === "layers" && sameLayers(note.layers, layers)
        : open.from === "pin" || (!note.sent && gone(note))),
  )
  const noted = opened?.layers ?? layers
  const [first] = noted
  const name =
    opened?.name ??
    (first === undefined ? "" : noted.length === 1 ? labelOf(first) : slideNotesCopy.layers(noted.length))
  const box = around(noted) ?? (opened === undefined ? null : nowhere)
  const close = () => {
    setOpen(null)
    if (layers.length > 0) pick([])
  }
  const change = (next: (all: readonly SlideNote[]) => readonly SlideNote[]) =>
    setReviewed((was) => ({ ...was, last: was.last === "sending" ? "sending" : "none", notes: next(was.notes) }))
  const revise = (id: number, to: Partial<SlideNote>) =>
    change((all) => all.map((note) => (note.id === id ? { ...note, ...to } : note)))
  const write = (words: string) => {
    if (opened !== undefined) return revise(opened.id, { words })
    const id = reviewed.made
    setOpen({ id, from: "layers" })
    setReviewed((was) => ({
      ...was,
      made: id + 1,
      last: was.last === "sending" ? "sending" : "none",
      notes: [...was.notes, { id, slide, layers, name, words, sent: false }],
    }))
  }
  const shown = box !== null
  const onEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (composing(event) || event.key !== "Escape") return
    event.preventDefault()
    close()
  })
  const bare = layers.length === 0
  const onCleared = useEffectEvent(() => {
    if (open?.from === "layers" && opened === undefined) setOpen(null)
  })
  useEffect(() => {
    if (bare) onCleared()
  }, [bare])
  const onAway = useEffectEvent((event: MouseEvent) => {
    if (open?.from === "pin" && !(event.target as Element).closest("[data-slide-notes]")) setOpen(null)
  })
  useEffect(() => {
    if (!shown) return
    setReviewed((was) => (was.last === "sent" ? { ...was, last: "none" } : was))
    const away = (event: MouseEvent) => onAway(event)
    const listen = (event: globalThis.KeyboardEvent) => onEscape(event)
    document.addEventListener("keydown", listen, true)
    document.addEventListener("click", away, true)
    document.documentElement.dataset.noting = ""
    return () => {
      document.removeEventListener("keydown", listen, true)
      document.removeEventListener("click", away, true)
      delete document.documentElement.dataset.noting
    }
  }, [shown, setReviewed])
  const pinned: ({ readonly note: SlideNote } & Spot)[] = []
  for (const note of notes) {
    if (note.slide !== slide || (!note.sent && !waiting.includes(note))) continue
    const at = around(note.layers) ?? (note.sent ? null : nowhere)
    if (at !== null) pinned.push({ note, ...freeSpot({ x: at.right * scale, y: at.top * scale }, pinned, paper) })
  }

  return (
    <div className="deck-view-notes" data-slide-notes>
      {pinned.map(({ note, x, y }) => {
        const number = waiting.indexOf(note) + 1
        return (
          <span
            key={note.id}
            className="deck-view-pin"
            style={{ left: x, top: y }}
            data-sent={note.sent ? "" : undefined}
          >
            <Button
              variant="ghost"
              size="bare"
              aria-label={note.sent ? slideNotesCopy.sentNote(note.name) : slideNotesCopy.note(number, note.name)}
              aria-expanded={opened === note}
              onClick={() => {
                if (layers.length > 0) pick([])
                setOpen(opened === note ? null : { id: note.id, from: "pin" })
              }}
            >
              {note.sent ? null : number}
            </Button>
          </span>
        )
      })}
      {box !== null && (
        <div
          key={open?.from === "pin" && opened !== undefined ? opened.id : noted.join()}
          role="group"
          aria-label={name}
          className="deck-view-note"
          style={cardPlace(box, scale, room, paper)}
          onMouseDown={(event) => {
            if (!(event.target instanceof HTMLInputElement)) event.preventDefault()
          }}
        >
          <div className="deck-view-note-top">
            <span title={name} className="flex-1">
              {name}
            </span>
            {opened !== undefined && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  change((all) => all.filter((note) => note.id !== opened.id))
                  close()
                }}
              >
                {slideNotesCopy.remove}
              </Button>
            )}
            <Button variant="ghost" size="icon" className="size-7" aria-label={slideNotesCopy.close} onClick={close}>
              <EditorIcon name="x" size={14} strokeWidth={2} />
            </Button>
          </div>
          {opened?.sent === true ? (
            <>
              <p>{opened.words}</p>
              <div className="deck-view-note-quick">
                <Button variant="ghost" size="sm" onClick={() => revise(opened.id, { sent: false })}>
                  {slideNotesCopy.sendAgain}
                </Button>
              </div>
            </>
          ) : (
            <NoteWords
              name={name}
              words={opened?.words ?? ""}
              quick={noted.every((id) => wordsOf(id) !== "") ? slideNotesCopy.quick.text : slideNotesCopy.quick.other}
              onWrite={write}
              onDone={close}
            />
          )}
        </div>
      )}
    </div>
  )
}

export function SendNotes({
  deck,
  view,
  review: { reviewed, setReviewed, say, held },
}: {
  readonly deck: { readonly id: string; readonly name: string }
  readonly view: doom.Doom
  readonly review: Review
}) {
  const { notes, last } = reviewed
  const slides = doom.slidesOf(view).map(({ id }) => id)
  const waiting = waitingNotes(slides, notes)
  const count = waiting.length
  const send = async (from: HTMLElement) => {
    const { text, told } = noteMessage({ ...deck, product: doom.deckProduct(view) }, slides, waiting)
    setReviewed((was) => ({ ...was, last: "sending" }))
    const taken = await say(text)
    if (taken && document.activeElement === from)
      from.closest(".deck-view-room")?.querySelector<HTMLElement>("main")?.focus()
    setReviewed((was) => ({
      ...was,
      notes: taken ? was.notes.map((note) => (told.includes(note) ? { ...note, sent: true } : note)) : was.notes,
      last: taken ? "sent" : "refused",
    }))
  }
  const sent = last === "sent" && !notes.some(unsent)
  return (
    <>
      <span role="status" className={sent ? "deck-view-notes-sent" : "sr-only"}>
        {sent ? slideNotesCopy.sent : last === "refused" && count > 0 ? slideNotesCopy.refused : null}
      </span>
      {count > 0 && (
        <span className="deck-view-send">
          <Button
            variant="ghost"
            size="sm"
            disabled={held || last === "sending"}
            focusableWhenDisabled
            onClick={(event) => void send(event.currentTarget)}
          >
            {last === "refused" ? slideNotesCopy.retry(count) : slideNotesCopy.send(count)}
          </Button>
        </span>
      )}
    </>
  )
}
