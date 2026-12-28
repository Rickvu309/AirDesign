import { runTimesLimit, runUndoStays, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import { writersOf } from "./came-from.js"
import type { Redoable, RedoneRun, Refused, RunTimes, Sent, Synced, TurnedRun } from "./doom-deck-types.js"
import { ownedAt } from "./doom-queue.js"
import type { DoomRemote } from "./doom-remote.js"
import { pastBy, type ReadRun, runToUndo, undoneTurnOf } from "./run-log.js"
import type { Pressed, PressesOver } from "./turn-replay.js"

type Pushed = (Sent & { readonly before: doom.Doom; readonly writes: readonly doom.Write[] }) | Refused

type RunTurnsHost = {
  readonly remote: DoomRemote
  readonly deck: DeckId
  readonly view: () => doom.Doom
  readonly author: doom.Author
  readonly nextOnce: () => string
  readonly measure: () => doom.Measure
  readonly catchUp: () => Promise<{ readonly ok: boolean }>
  readonly sync: () => Promise<Synced>
  readonly hold: (nodes: readonly string[]) => Promise<boolean>
  readonly server: () => doom.Doom
  readonly readRun: ReadRun
  readonly turned: ReadonlyMap<string, Pressed>
  readonly pressedOn: PressesOver
  readonly land: (now: doom.Doom, edit: doom.Edit, after: doom.Doom, pressed?: Pressed) => Pushed
  readonly undone: (run: string, now: doom.Doom, pushed: Exclude<Pushed, Refused>, pressed: Pressed) => void
  readonly redone: (run: string) => void
}

export function runTurnsOf(host: RunTurnsHost) {
  const { remote, deck, view } = host

  async function redoing(run: string): Promise<{ readonly now: doom.Doom; readonly redone: doom.Undoing } | RedoneRun> {
    if (view().runs.get(run)?.undone !== true) return { ok: false, reason: "nothing" }
    if (!(await host.catchUp().catch(() => ({ ok: false }))).ok) return { ok: false, reason: "offline" }
    const sent = host.server().runs.get(run)?.undone === true || (await host.sync().catch(() => ({ ok: false }))).ok
    if (!sent) return { ok: false, reason: "offline" }
    if (view().runs.get(run)?.undone !== true) return { ok: false, reason: "nothing" }
    const read = await undoneTurnOf(remote, deck, view, run, host.hold)
    if (!read.ok) return read
    const now = view()
    if (now.runs.get(run)?.undone !== true) return { ok: false, reason: "nothing" }
    const redone = doom.redoRun(now, read.turn, {
      author: host.author,
      once: host.nextOnce(),
      measure: host.measure(),
      owned: new Set(),
      runUndo: { run, undone: false },
      variables: variablesOf,
      readBase: now.rev,
    })
    if ("changed" in redone) return { ok: false, reason: "changed", changed: redone.changed }
    if (doom.isRefusal(redone)) return { ok: false, reason: "refused", refused: redone }
    return { now, redone }
  }

  return {
    async undoRun(run: string): Promise<TurnedRun> {
      let read = runToUndo(await host.readRun(run, view).catch(() => undefined), view(), run)
      if (!read.ok) return read
      let edits: readonly doom.RunEdit[] = read.edits
      for (let tries = 0; tries < 3; tries += 1) {
        const written = view().runs.get(run)?.wrote
        const past = await doom.pastUndone(view(), read.edits, pastBy(host.readRun, view, host.server, host.turned))
        if (view().runs.get(run)?.undone !== true && view().runs.get(run)?.wrote === written) {
          edits = past
          break
        }
        read = runToUndo(await host.readRun(run, view).catch(() => undefined), view(), run)
        if (!read.ok) return read
        edits = read.edits
      }
      const { started } = read
      const now = view()
      const undoable = { run: edits, started }
      const owned = ownedAt(now, host.turned.keys())
      const writers = writersOf(now, edits, host.turned)
      const undone = doom.undo(now, undoable, {
        author: host.author,
        once: host.nextOnce(),
        measure: host.measure(),
        owned,
        writers,
        runUndo: { run, undone: true },
        variables: variablesOf,
        readBase: now.rev,
      })
      if (doom.isRefusal(undone)) return { ok: false, reason: "refused", refused: undone }
      const stays = runUndoStays(edits, undone, doom.writtenBy(now, writers), owned)
      if (undone.edit.writes.length === 0)
        return [...stays.kept, ...stays.left, ...stays.waiting].length === 0
          ? { ok: false, reason: "nothing" }
          : { ok: false, reason: "left", ...stays }
      const pressed = host.pressedOn(host.server(), now, undone.edit.writes, [], undoable)
      const pushed = host.land(now, undone.edit, undone.after, pressed)
      if (!pushed.ok) return { ok: false, reason: "refused", refused: pushed.refused }
      host.undone(run, now, pushed, pressed)
      return { ok: true, once: pushed.once, saved: pushed.saved, ...stays }
    },
    async runTimes(runs: readonly string[]): Promise<RunTimes | undefined> {
      if (runs.length === 0) return { times: new Map(), reads: new Map() }
      const answer = await remote.runs?.({ deck, runs: runs.slice(0, runTimesLimit) }).catch(() => undefined)
      return answer?.ok === true
        ? {
            times: new Map(Object.entries(answer.times).map(([run, at]) => [run, Date.parse(at)])),
            reads: new Map(Object.entries(answer.reads)),
          }
        : undefined
    },
    async redoable(run: string): Promise<Redoable> {
      const found = await redoing(run)
      return "redone" in found ? { ok: true } : found
    },
    async redoRun(run: string): Promise<RedoneRun> {
      const found = await redoing(run)
      if (!("redone" in found)) return found
      const pushed = host.land(found.now, found.redone.edit, found.redone.after)
      if (!pushed.ok) return { ok: false, reason: "refused", refused: pushed.refused }
      host.redone(run)
      return { ok: true, once: pushed.once, saved: pushed.saved }
    },
  }
}
