import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it, vi } from "vitest"
import { slideIdsChangedByRuns, slidesChangedByRuns, viewAtRev } from "./changed-slides"

function agentEdit(
  view: doom.Doom,
  run: string,
  node: doom.NodeId,
  write: Pick<doom.Write, "prop" | "value"> = named,
): doom.Doom {
  const edited = doom.applyEdit(view, {
    once: `${run}-${node}-${String(view.rev)}`,
    rev: doom.rev(view.rev + 1),
    author: { kind: "agent", id: "aira", run, name: "Aira" },
    writes: [{ node, ...write }],
    ...(view.runs.has(run) ? {} : { phase: "start" as const }),
  })
  if (doom.isRefusal(edited)) throw new Error(edited.refused)
  return edited
}

const named = { prop: "name", value: "Edited" } as const

describe("the slides an exchange's runs changed", () => {
  it("lists them in deck order and leaves out other runs", () => {
    const grown = doom.doomFromTree({
      theme: testTheme,
      slides: [{ children: [{ type: "shape" }] }, { children: [{ type: "shape" }] }, { children: [{ type: "shape" }] }],
    })
    const [first, second, third] = grown.slides as [doom.NodeId, doom.NodeId, doom.NodeId]
    const shape = (slide: doom.NodeId) => grown.doom.children.get(slide)![0]!
    const view = [
      ["run-a", third],
      ["run-a", first],
      ["run-b", second],
    ].reduce((each, [run, slide]) => agentEdit(each, run as string, shape(slide as doom.NodeId)), grown.doom)
    expect([...slidesChangedByRuns(view, ["run-a"]).keys()]).toEqual([first, third])
    expect([...slidesChangedByRuns(view, ["run-a", "run-b"]).keys()]).toEqual([first, second, third])
    expect([...slidesChangedByRuns(view, ["elsewhere"]).keys()]).toEqual([])
    expect(slideIdsChangedByRuns(view, ["run-a", "run-b"])).toEqual([first, second, third])
  })

  it("marks each slide so any later write or removal inside it shows", () => {
    const grown = doom.doomFromTree({
      theme: testTheme,
      slides: [{ children: [{ type: "shape" }, { type: "shape" }] }, { children: [{ type: "shape" }] }],
    })
    const [first, second] = grown.slides as [doom.NodeId, doom.NodeId]
    const [kept, removed] = grown.doom.children.get(first) as [doom.NodeId, doom.NodeId]
    const built = agentEdit(agentEdit(grown.doom, "run", kept), "run", grown.doom.children.get(second)![0]!)
    const marked = slidesChangedByRuns(built, ["run"])
    const elsewhere = agentEdit(built, "run", grown.doom.children.get(second)![0]!)
    expect(slidesChangedByRuns(elsewhere, ["run"]).get(first)).toBe(marked.get(first))
    expect(slidesChangedByRuns(elsewhere, ["run"]).get(second)).not.toBe(marked.get(second))
    const written = agentEdit(built, "run", kept)
    expect(slidesChangedByRuns(written, ["run"]).get(first)).not.toBe(marked.get(first))
    const emptied = agentEdit(built, "run", removed, { prop: "parent", value: null })
    expect(slidesChangedByRuns(emptied, ["run"]).get(first)).not.toBe(marked.get(first))
    const gone = agentEdit(built, "run", first, { prop: "parent", value: null })
    expect(slidesChangedByRuns(gone, ["run"]).has(first)).toBe(false)
  })

  it("reads the slides once the deck has caught up to the last edit, or when the person stops", async () => {
    const listeners = new Set<() => void>()
    let server = doom.emptyDoom
    const deck = {
      view: () => server,
      server: () => server,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    }
    const later = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom
    const caughtUp = viewAtRev(deck, later.rev, new AbortController().signal)
    const settled = vi.fn()
    void caughtUp.then(settled)
    await Promise.resolve()
    expect(settled).not.toHaveBeenCalled()
    server = later
    for (const listener of listeners) listener()
    await expect(caughtUp).resolves.toBe(later)
    expect(listeners.size).toBe(0)

    const stopping = new AbortController()
    const stopped = viewAtRev(deck, later.rev + 5, stopping.signal)
    stopping.abort()
    await expect(stopped).resolves.toBe(later)
  })
})
