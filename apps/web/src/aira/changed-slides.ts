import * as doom from "@airdesign/doom"
import type { DoomView } from "@airdesign/live"

const syncWaitMs = 10_000

function changedSlidesOf(
  view: doom.Doom,
  runs: readonly string[],
): { readonly slides: readonly doom.Node[]; readonly appearanceAt: number } {
  const changed = new Set<doom.NodeId>()
  let appearanceAt = 0
  for (const id of runs) {
    const run = view.runs.get(id)
    if (run === undefined || run.undone) continue
    for (const slide of run.changedSlides ?? []) changed.add(slide)
    appearanceAt = Math.max(appearanceAt, run.deckAppearanceRev ?? 0)
  }
  const slides = doom
    .slidesOf(view)
    .filter(({ id }) => changed.has(id) || (view.revs.get(id)?.get("type") ?? Infinity) <= appearanceAt)
  return { slides, appearanceAt }
}

export function slideIdsChangedByRuns(view: doom.Doom, runs: readonly string[]): readonly doom.NodeId[] {
  return changedSlidesOf(view, runs).slides.map((slide) => slide.id)
}

export function slidesChangedByRuns(view: doom.Doom, runs: readonly string[]): ReadonlyMap<doom.NodeId, string> {
  const { slides, appearanceAt } = changedSlidesOf(view, runs)
  return new Map(slides.map((slide) => [slide.id, slideMark(view, slide, appearanceAt)]))
}

function slideMark(view: doom.Doom, slide: doom.Node, appearanceAt: number): string {
  const nodes = [slide, ...doom.descendantsOf(view, slide.id)]
  const newest = nodes.reduce((rev, node) => Math.max(rev, node.rev), appearanceAt)
  return `${String(newest)}:${String(nodes.length)}`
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
