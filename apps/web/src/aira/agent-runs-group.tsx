import { undoStaysNote, type DoomRunTimes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { DoomDeck, Redoable } from "@airdesign/live"
import { useEffect, useState, useSyncExternalStore } from "react"
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { agentRunRead, agentRunWords, agentRunsCopy, agentShownName, redoBlocked } from "@/copy/agent-runs-copy"
import { age } from "@/copy/deck-time-copy"
import { undoCopy } from "@/copy/undo-copy"
import type { EditingRuns } from "@/editing/use-editing-now"
import { useDoomSlice } from "@/lib/doom-slice"
import { undoAgentRun } from "./agent-undo"
import { layerLabel } from "./layer-label"
import { useOpenProduct } from "@/lib/open-product"

type RunsDeck = Pick<DoomDeck, "deck" | "view" | "subscribe" | "undoRun" | "redoRun" | "redoable" | "runTimes">

export type ShownRuns = { readonly deck: RunsDeck; readonly editing: EditingRuns }

type RunRead = Extract<DoomRunTimes, { readonly ok: true }>["reads"][string]

const shownRuns = 8
const dayLength = 86_400_000

type Row = Pick<doom.ListedRun, "id" | "name" | "undone"> & { readonly slides: number }

const rowsOf = (view: doom.Doom): readonly Row[] =>
  doom
    .runsOf(view)
    .slice(0, shownRuns)
    .map(({ id, name, undone, changedSlides }) => ({
      id,
      name,
      undone,
      slides: changedSlides?.length ?? 0,
    }))

const sameRows = (held: readonly Row[], next: readonly Row[]) =>
  held.length === next.length &&
  held.every(
    (row, at) =>
      row.id === next[at]!.id &&
      row.undone === next[at]!.undone &&
      row.slides === next[at]!.slides &&
      row.name === next[at]!.name,
  )

type RedoAnswer = Redoable & { readonly attempted?: true }

type Turning = "undoing" | "redoing" | { readonly note: string }

const noteClass = "text-[length:var(--type-caption)] leading-[var(--leading-dense)] text-pretty text-muted-foreground"

function redoNote(view: doom.Doom, found: RedoAnswer | undefined): string | undefined {
  if (found === undefined || found.ok) return undefined
  if (found.reason === "changed") return redoBlocked(found.changed.map((id) => layerLabel(view, id)))
  if (found.reason === "expired") return agentRunsCopy.redoTooOld(doom.limits.undoDays)
  if (found.reason === "unavailable") return agentRunsCopy.redoUnavailable
  return found.attempted && found.reason !== "nothing" ? agentRunsCopy.redoFailed : undefined
}

export function AgentRunsGroup({ deck, editing, now }: ShownRuns & { readonly now: number }) {
  const product = useOpenProduct()
  const rows = useDoomSlice(deck, rowsOf, sameRows)
  const editingRuns = useSyncExternalStore(editing.subscribe, editing.runs)
  const [times, setTimes] = useState<ReadonlyMap<string, number>>(new Map())
  const [reads, setReads] = useState<ReadonlyMap<string, RunRead>>(new Map())
  const [redos, setRedos] = useState<ReadonlyMap<string, RedoAnswer>>(new Map())
  const [turning, setTurning] = useState<ReadonlyMap<string, Turning>>(new Map())
  const ids = rows.map((row) => row.id).join(" ")
  const undone = rows
    .filter((row) => row.undone)
    .map((row) => row.id)
    .join(" ")

  useEffect(() => {
    let current = true
    const runs = ids === "" ? [] : ids.split(" ")
    void deck.runTimes(runs).then((found) => {
      if (current && found !== undefined) {
        setTimes(found.times)
        setReads(found.reads)
      }
    })
    return () => {
      current = false
    }
  }, [deck, ids])

  useEffect(() => {
    let current = true
    const asked = undone === "" ? [] : undone.split(" ")
    setRedos((held) => new Map([...held].filter(([run]) => asked.includes(run))))
    for (const run of asked)
      void deck.redoable(run).then((found) => {
        if (current) setRedos((held) => new Map(held).set(run, found))
      })
    return () => {
      current = false
    }
  }, [deck, undone])

  if (rows.length === 0) return null

  const mark = (run: string, state: Turning | undefined) =>
    setTurning((held) => {
      const next = new Map(held)
      if (state === undefined) next.delete(run)
      else next.set(run, state)
      return next
    })

  async function undo(run: string) {
    mark(run, "undoing")
    const turned = await undoAgentRun(deck)(deck.deck, run)
    if (typeof turned === "object") {
      const note = undoStaysNote(agentShownName(deck.view().runs.get(run)?.name ?? ""), turned)
      mark(run, note === "" ? undefined : { note })
      return
    }
    mark(run, {
      note:
        turned === "size"
          ? agentRunsCopy.undoTooLarge
          : turned === "expired"
            ? agentRunsCopy.undoTooOld(doom.limits.undoDays)
            : turned === "refused"
              ? agentRunsCopy.undoRefused
              : agentRunsCopy.undoFailed,
    })
  }

  async function redo(run: string) {
    mark(run, "redoing")
    const redone = await deck.redoRun(run)
    mark(run, undefined)
    if (!redone.ok && deck.view().runs.get(run)?.undone)
      setRedos((held) => new Map(held).set(run, { ...redone, attempted: true }))
  }

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup data-agent-runs="">
        <DropdownMenuLabel variant="caption">{agentRunsCopy.title}</DropdownMenuLabel>
        {rows.map((row) => {
          const at = times.get(row.id)
          const tooOld = at !== undefined && now - at > doom.limits.undoDays * dayLength
          const state = turning.get(row.id)
          const isEditing = editingRuns.has(row.id)
          const busy = state === "undoing" || state === "redoing"
          const found = redos.get(row.id)
          const blocked = row.undone ? redoNote(deck.view(), found) : undefined
          const note =
            typeof state === "object"
              ? state.note
              : isEditing
                ? undefined
                : tooOld && !row.undone
                  ? agentRunsCopy.undoTooOld(doom.limits.undoDays)
                  : blocked
          const name = agentShownName(row.name)
          const read = reads.get(row.id)
          const meta = isEditing
            ? agentRunsCopy.editing
            : agentRunWords[product].meta({
                slides: row.slides,
                undone: row.undone,
                ago: at === undefined ? undefined : age(at, now),
              })
          const action =
            isEditing || (tooOld && !row.undone)
              ? undefined
              : row.undone
                ? found === undefined || found.ok || found.reason === "offline"
                  ? "redo"
                  : undefined
                : "undo"
          return (
            <div key={row.id} data-agent-run={row.id} className="flex items-start gap-2 py-1 pr-1 pl-1.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-xs text-foreground" title={name}>
                  {name}
                </span>
                <span className={noteClass}>{meta}</span>
                {read === undefined ? null : (
                  <span className={cn(noteClass, "pt-0.5 break-words")} data-agent-run-read="">
                    {agentRunRead(read)}
                  </span>
                )}
                {note === undefined || note === "" ? null : (
                  <span className={cn(noteClass, "pt-0.5")} data-agent-run-note="">
                    {note}
                  </span>
                )}
              </span>
              {action === undefined ? null : (
                <DropdownMenuItem
                  closeOnClick={false}
                  disabled={busy || (action === "redo" && found === undefined)}
                  aria-label={`${action === "undo" ? undoCopy.undo : undoCopy.redo} ${name}'s changes`}
                  data-agent-run-action={action}
                  variant="quiet"
                  className="h-6 shrink-0 gap-1"
                  onClick={() => void (action === "undo" ? undo(row.id) : redo(row.id))}
                >
                  <EditorIcon name={action} size={13} />
                  {busy
                    ? state === "undoing"
                      ? agentRunsCopy.undoing
                      : agentRunsCopy.redoing
                    : action === "undo"
                      ? undoCopy.undo
                      : undoCopy.redo}
                </DropdownMenuItem>
              )}
            </div>
          )
        })}
      </DropdownMenuGroup>
    </>
  )
}
