import type * as doom from "@airdesign/doom"
import type { Queued } from "./doom-queue.js"
import type { Pressed } from "./turn-replay.js"

type Run = { readonly edits: doom.RunEdit[] | "size" | "expired" | undefined; readonly started?: doom.Doom | undefined }

export function runUndoReworker(
  turned: Map<string, Pressed>,
  read: (run: string, viewOf: () => doom.Doom) => Promise<Run | undefined>,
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
    const edits = run?.edits
    if (edits === undefined || edits === "size" || edits === "expired" || head() !== queued) return false
    turned.set(once, { ...pressed, block: { run: edits, started: run?.started } })
    return (await stand(once)) !== false
  }
}
