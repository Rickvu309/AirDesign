import type { Synced } from "./doom-deck-types.js"
import { FailedAnswer } from "./doom-remote.js"
import type { Reach } from "./doom-status.js"

const lastingFailures = 5

export const offline = { ok: false, reason: "offline" } as const

export async function caughtUpTo(
  rev: number,
  revision: () => number,
  catchUp: () => Promise<{ readonly ok: boolean }>,
): Promise<boolean> {
  while (revision() < rev) {
    const before = revision()
    if (!(await catchUp()).ok || revision() === before) return revision() >= rev
  }
  return true
}
const failing = { ok: false, reason: "failing" } as const

export function reachOf() {
  let link: Reach = "reached"
  let halted = false
  let last = { once: "", kind: "", count: 0, lasting: false }
  const failed = (once: string, kind: string, lasting: boolean): Synced => {
    const again = last.once === once && last.kind === kind
    last = { once, kind, count: again ? last.count + 1 : 1, lasting }
    return failing
  }
  return {
    link: () => link,
    halted: () => halted,
    failing: () => link === "failing" && !halted,
    retrying: () => link === "offline" || (link === "failing" && !halted),
    reached() {
      const changed = link !== "reached"
      link = "reached"
      return changed
    },
    synced(result: Synced) {
      link = result.ok ? "reached" : result.reason
      halted =
        !result.ok &&
        ((result.reason === "blocked" && result.refusal !== "session") ||
          (result.reason === "failing" && last.lasting && last.count >= lastingFailures))
    },
    failed,
    thrown: (once: string, error: unknown): Synced =>
      error instanceof FailedAnswer ? failed(once, String(error.status), error.status < 500) : offline,
  }
}
