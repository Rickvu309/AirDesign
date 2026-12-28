import { isLive } from "../model/index.js"
import type { Doom, NodeId, Rev } from "../model/index.js"
import type { Replaced, RunEdit } from "./invert-run.js"

type UndoneRun = { readonly edits: readonly RunEdit[]; readonly undone: number | undefined }

export type PastBy = {
  readonly read: (run: string) => Promise<UndoneRun | undefined>
  readonly wroteFirst?: (was: Replaced) => Rev | undefined
}

const leadsNowhere = (fold: Doom, { key, value }: Replaced) =>
  key === "parent" && !isLive(fold.nodes.get((value as { readonly id: NodeId } | null)?.id as NodeId))

export async function pastUndone(fold: Doom, edits: readonly RunEdit[], by: PastBy): Promise<readonly RunEdit[]> {
  const own = new Set(edits.map(({ rev }) => rev))
  const reads = new Map<string, Promise<UndoneRun | undefined>>()
  const readOnce = (run: string) => {
    const read = reads.get(run) ?? by.read(run)
    reads.set(run, read)
    return read
  }
  const takenBack = async (at: Rev, covered: Rev) => {
    for (const [name, { undone, started, wrote }] of fold.runs) {
      if (!undone || at < started || at > wrote) continue
      const run = await readOnce(name)
      const edit = run?.edits.find(({ rev }) => rev === at)
      if (edit !== undefined) return run?.undone !== undefined && run.undone > covered ? edit : undefined
    }
    return undefined
  }
  const before = async (was: Replaced, covered: Rev): Promise<Replaced | undefined> => {
    const at = was.rev === null ? null : (by.wroteFirst?.(was) ?? was.rev)
    if (at === null || own.has(at)) return was
    const edit = await takenBack(at, covered)
    if (edit === undefined) return was
    const older = edit.replaced.find(({ node, key }) => node === was.node && key === was.key)
    if (older === undefined || (older.rev ?? 0) >= at || leadsNowhere(fold, older)) return undefined
    return before(older, at)
  }
  return Promise.all(
    edits.map(async (edit) => ({
      ...edit,
      replaced: await Promise.all(edit.replaced.map(async (was) => (await before(was, edit.rev)) ?? was)),
    })),
  )
}
