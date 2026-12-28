import * as doom from "@airdesign/doom"

const watchedRuns = 20

export type WatchedRun = { readonly started: doom.Doom; readonly edits: doom.RunEdit[]; readonly seen: number }

export function watchedRunsOf(now: () => number, opened: number | undefined) {
  const watched = new Map<string, WatchedRun>()
  const undoneAt = new Map<string, number>()
  let heard: { readonly at: number; readonly head: number } | undefined
  let caught = opened
  const reached = (rev: number) => {
    if (heard === undefined || heard.head > rev) return
    caught = Math.max(caught ?? heard.at, heard.at)
    heard = undefined
  }
  return {
    recent(run: string) {
      const seen = watched.get(run)
      return seen !== undefined && seen.seen >= now() - doom.limits.undoDays * 86_400_000 ? seen : undefined
    },
    undoneAt: (run: string) => undoneAt.get(run),
    clear: () => watched.clear(),
    reached,
    async hear<A extends { readonly ok: boolean; readonly rev?: number }>(ask: () => Promise<A>) {
      const at = now()
      const answer = await ask()
      if (answer.ok && answer.rev !== undefined && (heard === undefined || at >= heard.at))
        heard = { at, head: answer.rev }
      return answer
    },
    watch(author: string | undefined, read: doom.Landed, before: doom.Doom) {
      const run = read.runUndo?.run ?? author
      if (read.runUndo?.undone === true) undoneAt.set(read.runUndo.run, read.rev)
      if (run === undefined || read.runUndo?.undone === true) return
      if (read.phase === "start" || read.runUndo?.undone === false) {
        watched.delete(run)
        if (caught === undefined) return
        watched.set(run, { started: before, edits: [], seen: caught })
        const oldest = watched.keys().next().value
        if (watched.size > watchedRuns && oldest !== undefined) watched.delete(oldest)
      }
      watched.get(run)?.edits.push({ ...read, replaced: doom.replacedBy(before, read) })
    },
  }
}
