import type { DoomRefusal } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import type { Notice } from "./doom-deck-types.js"
import type { Queued } from "./doom-queue.js"

export const lostBlockEdits = (edit: doom.Edit) => edit.writes.some((write) => (write.rebuildDrop?.length ?? 0) > 0)

export function dropNotices(
  queue: readonly Queued[],
  gone: readonly string[],
  once: string,
  refusal: Omit<Notice, "once">,
): readonly Notice[] {
  const dropped = new Set(gone)
  return queue.flatMap((each) => {
    const name = each.edit.once
    if (!dropped.has(name) || each.follows !== undefined) return []
    return [{ once: name, ...(name === once ? refusal : { refused: "stale" as const, because: once }) }]
  })
}

export function setAsideBy(answer: DoomRefusal): Omit<Notice, "once"> | undefined {
  if (answer.refusal === "size" || answer.refusal === "field")
    return { refused: answer.refusal === "size" ? "limit" : "shape" }
  if (answer.refusal !== "edit") return undefined
  return {
    refused: answer.refused,
    ...(answer.node === undefined ? {} : { node: answer.node }),
    ...(answer.prop === undefined ? {} : { prop: answer.prop }),
    ...(answer.field === undefined ? {} : { field: answer.field }),
  }
}
