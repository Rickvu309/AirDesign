import * as doom from "@airdesign/doom"
import type { Queued } from "./doom-queue.js"
import { pastBy, type ReadRun } from "./run-log.js"
import type { Pressed } from "./turn-replay.js"

export function runUndoReworker(
  turned: Map<string, Pressed>,
  read: ReadRun,
  server: () => doom.Doom,
  head: () => Queued | undefined,
  stand: (once: string) => Promise<boolean | "again">,
): (queued: Queued) => Promise<boolean> {
  const reworks = new Map<string, number>()
  return async (queued) => {
    const { once, runUndo, readBase } = queued.edit
    const pressed = turned.get(once)
    if (runUndo?.undone !== true || readBase === undefined || pressed === undefined) return false
    const tries = reworks.get(once) ?? 0
    if (tries >= 3) return false
    reworks.set(once, tries + 1)
    const run = await read(runUndo.run, server).catch(() => undefined)
    if (run?.edits === undefined || typeof run.edits === "string") return false
    const edits = await doom.pastUndone(server(), run.edits, pastBy(read, server, server, turned))
    if (head() !== queued) return false
    turned.set(once, { ...pressed, block: { run: edits, started: run.started } })
    return (await stand(once)) !== false
  }
}
