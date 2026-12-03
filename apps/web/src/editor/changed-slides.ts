import * as doom from "@airdesign/doom"
import type { DoomView } from "@airdesign/live"

const syncWaitMs = 10_000

export function slidesChangedByRuns(view: doom.Doom, runs: readonly string[]): readonly doom.NodeId[] {
  const changed = new Set<doom.NodeId>()
  let appearanceAt = 0
  for (const id of runs) {
    const run = view.runs.get(id)
    if (run === undefined || run.undone) continue
    for (const slide of run.changedSlides ?? []) changed.add(slide)
    appearanceAt = Math.max(appearanceAt, run.deckAppearanceRev ?? 0)
  }
  return doom
    .slidesOf(view)
    .map(({ id }) => id)
    .filter((slide) => changed.has(slide) || (view.revs.get(slide)?.get("type") ?? Infinity) <= appearanceAt)
}

export function viewAtRev(
  deck: Pick<DoomView, "view" | "server" | "subscribe">,
  rev: number,
  signal: AbortSignal,
): Promise<doom.Doom> {
  return new Promise((resolve) => {
    const done = () => {
      unsubscribe()
      clearTimeout(timer)
      signal.removeEventListener("abort", done)
      resolve(deck.view())
    }
    const check = () => {
      if (deck.server().rev >= rev) done()
    }
    const unsubscribe = deck.subscribe(check)
    const timer = setTimeout(done, syncWaitMs)
    signal.addEventListener("abort", done, { once: true })
    check()
  })
}
