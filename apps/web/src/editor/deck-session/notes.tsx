import * as doom from "@airdesign/doom"
import { memo, useCallback, useEffect, useRef, useState } from "react"
import { NotesBar } from "./notes-bar"
import { intentWrites } from "./editor-intents"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "./use-deck"

const idle = 600

const notesStartOpen = { deck: true, page: false } satisfies Record<doom.Product, boolean>

let sessions = 0

export function notesOf(view: doom.Doom, slide: doom.NodeId): string {
  return doom.propOf(view.nodes.get(slide), "notes")?.chars ?? ""
}

type Draft = { readonly slide: doom.NodeId; readonly text: string }

function DoomNotes(props: {
  readonly client: EditorClient
  readonly notes: string
  readonly slide: doom.NodeId
  readonly readOnly?: boolean
}) {
  const { client, notes, slide } = props
  const [draft, setDraft] = useState<Draft | null>(null)
  const held = useRef<Draft | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const step = useRef<string | null>(null)
  const latest = useRef(client)
  useEffect(() => {
    latest.current = client
  })

  function commit() {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    const pending = held.current
    held.current = null
    if (pending === null) return
    const deck = latest.current
    const now = deck.view()
    const changed = now.nodes.get(pending.slide)?.type === "slide" && pending.text !== notesOf(now, pending.slide)
    const made = changed ? intentWrites(now, [{ op: "update", target: pending.slide, notes: pending.text }]) : null
    if (made !== null) deck.push(made.writes, step.current === null ? {} : { step: step.current })
    setDraft((now) => (now === pending ? null : now))
  }

  function leave() {
    commit()
    step.current = null
  }

  useEffect(() => leave, [slide])

  function edit(text: string) {
    const next = { slide, text }
    step.current ??= `notes:${String((sessions += 1))}`
    held.current = next
    setDraft(next)
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = setTimeout(commit, idle)
  }

  return (
    <div onBlur={leave}>
      <NotesBar
        text={draft !== null && draft.slide === slide ? draft.text : notes}
        startsOpen={notesStartOpen[doom.deckProduct(client.view())]}
        {...(props.readOnly === true ? {} : { onEdit: edit })}
      />
    </div>
  )
}

export const SlideNotes = memo(function SlideNotes(props: {
  readonly client: EditorClient
  readonly slide: doom.NodeId
  readonly readOnly: boolean
  readonly width: number
}) {
  const { client, slide, readOnly, width } = props
  const notes = useDoomSlice(
    client,
    useCallback((view: doom.Doom) => notesOf(view, slide), [slide]),
  )
  if (readOnly && notes.trim() === "") return null
  return (
    <>
      <div data-notes-width style={{ width }}>
        <DoomNotes client={client} notes={notes} slide={slide} readOnly={readOnly} />
      </div>
      <span className="block h-3" />
    </>
  )
})
