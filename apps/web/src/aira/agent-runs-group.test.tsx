import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import type { DoomDeck, Redoable } from "@airdesign/live"
import { act } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"
import { openedAs } from "@/lib/testing/opened-as"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } = await import("@/components/ui/dropdown-menu")
const { useEditingNow } = await import("@/editing/use-editing-now")
const { AgentRunsGroup } = await import("@/aira/agent-runs-group")
const { agentRunRead, agentRunsCopy, redoBlocked } = await import("@/copy/agent-runs-copy")

let unmount = () => {}

afterEach(() => {
  unmount()
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [{ children: [{ type: "shape", name: "Title" }] }, { children: [{ type: "shape" }] }],
})
const [first, second] = grown.slides as [doom.NodeId, doom.NodeId]
const title = grown.doom.children.get(first)![0]!
const other = grown.doom.children.get(second)![0]!

function ran(fold: doom.Doom, run: string, name: string, node: doom.NodeId, extra: Partial<doom.Landed> = {}) {
  const next = doom.applyEdit(fold, {
    once: run,
    rev: doom.rev(fold.rev + 1),
    author: { kind: "agent", id: run, run, name },
    writes: [{ node, prop: "opacity", value: 0.5 }],
    phase: "start",
    ...extra,
  })
  if (doom.isRefusal(next)) throw new Error(next.refused)
  return next
}

function wroteOn(fold: doom.Doom, run: string, node: doom.NodeId) {
  const next = doom.applyEdit(fold, {
    once: `${run}-more`,
    rev: doom.rev(fold.rev + 1),
    author: { kind: "agent", id: run, run },
    writes: [{ node, prop: "opacity", value: 0.5 }],
  })
  if (doom.isRefusal(next)) throw new Error(next.refused)
  return next
}

function stopped(fold: doom.Doom, run: string) {
  const next = doom.applyEdit(fold, {
    once: `${run}-stop`,
    rev: doom.rev(fold.rev + 1),
    author: { kind: "agent", id: run, run },
    writes: [],
    phase: "stop",
  })
  if (doom.isRefusal(next)) throw new Error(next.refused)
  return next
}

function deckOf(
  start: doom.Doom,
  redoable: Redoable = { ok: true },
  reads: readonly (readonly [
    string,
    { readonly from: string | null; readonly template: boolean; readonly readers: number | null },
  ])[] = [],
) {
  let view = start
  const listeners = new Set<() => void>()
  const set = (next: doom.Doom) => {
    view = next
    for (const listener of listeners) listener()
  }
  const turned = (run: string, undone: boolean) => {
    const at = view.runs.get(run)!
    set({ ...view, rev: doom.rev(view.rev + 1), runs: new Map(view.runs).set(run, { ...at, undone }) })
  }
  const deck = {
    deck: "deck" as never,
    view: () => view,
    caught: () => start.rev,
    set,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    undoRun: vi.fn(async (run: string) => {
      turned(run, true)
      return { ok: true, once: "u", saved: Promise.resolve(), kept: [], left: [], waiting: [] } as const
    }),
    redoRun: vi.fn<DoomDeck["redoRun"]>(async (run: string) => {
      turned(run, false)
      return { ok: true, once: "r", saved: Promise.resolve() } as const
    }),
    redoable: vi.fn(async () => redoable),
    runTimes: vi.fn(async (runs: readonly string[]) => ({
      times: new Map(runs.map((run) => [run, Date.now() - 60_000])),
      reads: new Map(reads),
    })),
  }
  return deck
}

async function mount(deck: ReturnType<typeof deckOf>) {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  unmount = () => {
    act(() => root.unmount())
    host.remove()
  }
  function Menu() {
    return (
      <DropdownMenu open>
        <DropdownMenuTrigger>History</DropdownMenuTrigger>
        <DropdownMenuContent>
          <AgentRunsGroup deck={deck} editing={useEditingNow(deck, Date.now)} now={Date.now()} />
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }
  await act(async () => root.render(openedAs("deck", <Menu />)))
  return () => document.body
}

const action = (run: string, kind: "undo" | "redo") =>
  document.querySelector<HTMLElement>(`[data-agent-run="${run}"] [data-agent-run-action="${kind}"]`)

it("lists an outside agent's run by its name with how many slides it changed and when, and undoes it", async () => {
  const deck = deckOf(stopped(ran(grown.doom, "claude", "Claude Code", title), "claude"))
  const page = await mount(deck)
  const row = page().querySelector('[data-agent-run="claude"]')!
  expect(row.textContent).toContain("Claude Code")
  expect(row.textContent).toContain("Changed 1 slide, just now")
  await act(async () => action("claude", "undo")!.click())
  expect(deck.undoRun).toHaveBeenCalledWith("claude")
  expect(row.textContent).toContain("Undone")
  expect(action("claude", "redo")).not.toBeNull()
  await act(async () => action("claude", "redo")!.click())
  expect(deck.redoRun).toHaveBeenCalledWith("claude")
  expect(action("claude", "undo")).not.toBeNull()
})

it("says why redo cannot bring a run back before the person clicks, and offers no Redo", async () => {
  const undone = stopped(ran(grown.doom, "codex", "Codex", title), "codex")
  const runs = new Map(undone.runs).set("codex", { ...undone.runs.get("codex")!, undone: true })
  const deck = deckOf({ ...undone, runs }, { ok: false, reason: "changed", changed: [title] })
  const page = await mount(deck)
  expect(page().querySelector('[data-agent-run="codex"] [data-agent-run-note]')?.textContent).toBe(
    redoBlocked(["“Title”"]),
  )
  expect(action("codex", "redo")).toBeNull()
})

it("shows a run still writing as editing now, with nothing to press, beside Aira's finished run", async () => {
  const aira = stopped(ran(grown.doom, "aira", "Aira", title), "aira")
  const deck = deckOf(aira)
  const page = await mount(deck)
  await act(async () => deck.set(ran(aira, "claude", "Claude Code", other)))
  expect(page().querySelector('[data-agent-run="claude"]')?.textContent).toContain("Editing now")
  expect(action("claude", "undo")).toBeNull()
  expect(action("aira", "undo")).not.toBeNull()
})

it("offers Undo on every run an agent left running once it has been quiet, and takes it back when the agent writes on", async () => {
  vi.useFakeTimers({ now: Date.now(), toFake: ["Date", "setTimeout", "clearTimeout"] })
  try {
    const deck = deckOf(grown.doom)
    const page = await mount(deck)
    const calls = ["one", "two", "three"]
    for (const run of calls) await act(async () => deck.set(ran(deck.view(), run, "Claude Code", other)))
    const shown = (run: string) => page().querySelector(`[data-agent-run="${run}"]`)?.textContent
    for (const run of calls) expect(shown(run)).toContain(agentRunsCopy.editing)
    await act(async () => vi.advanceTimersByTimeAsync(31_000))
    for (const run of calls) {
      expect(deck.view().runs.get(run)?.phase).toBe("running")
      expect(shown(run)).toContain("Changed 1 slide")
      expect(action(run, "undo")).not.toBeNull()
    }
    await act(async () => deck.set(wroteOn(deck.view(), "two", title)))
    expect(shown("two")).toContain(agentRunsCopy.editing)
    expect(action("two", "undo")).toBeNull()
    expect(action("three", "undo")).not.toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

it("says when a run read another deck and wrote here, beside its undo, and nothing for other runs", async () => {
  const both = ran(stopped(ran(grown.doom, "aira", "Aira", title), "aira"), "claude", "Claude Code", other)
  const read = { from: '"Board plan"', template: false, readers: 3 }
  const page = await mount(deckOf(stopped(both, "claude"), { ok: true }, [["claude", read]]))
  const marked = page().querySelector('[data-agent-run="claude"] [data-agent-run-read]')
  expect(marked?.textContent).toBe(agentRunRead(read))
  expect(marked?.textContent).toBe('Read "Board plan", then wrote here, where 3 other people can see it.')
  expect(agentRunRead({ ...read, from: null })).toBe(
    "Read other files earlier, then wrote here, where 3 other people can see it.",
  )
  expect(action("claude", "undo")).not.toBeNull()
  expect(page().querySelector('[data-agent-run="aira"] [data-agent-run-read]')).toBeNull()
})

it("forgets why an earlier undo could not be redone once the run comes back, and waits for the new undo's answer", async () => {
  const undone = stopped(ran(grown.doom, "codex", "Codex", title), "codex")
  const runs = new Map(undone.runs).set("codex", { ...undone.runs.get("codex")!, undone: true })
  const deck = deckOf({ ...undone, runs }, { ok: false, reason: "changed", changed: [title] })
  const page = await mount(deck)
  const note = () => page().querySelector('[data-agent-run="codex"] [data-agent-run-note]')
  expect(note()?.textContent).toBe(redoBlocked(["“Title”"]))
  let answer = (_: Redoable) => {}
  deck.redoable.mockImplementation(() => new Promise<Redoable>((done) => (answer = done)))
  await act(async () => void (await deck.redoRun("codex")))
  await act(async () => action("codex", "undo")!.click())
  expect(note()).toBeNull()
  expect(action("codex", "redo")?.hasAttribute("data-disabled")).toBe(true)
  await act(async () => answer({ ok: true }))
  expect(note()).toBeNull()
  expect(action("codex", "redo")?.hasAttribute("data-disabled")).toBe(false)
})

it("clears a failed redo message when another writer brings the run back", async () => {
  const deck = deckOf(stopped(ran(grown.doom, "codex", "Codex", title), "codex"))
  const page = await mount(deck)
  const note = () => page().querySelector('[data-agent-run="codex"] [data-agent-run-note]')
  await act(async () => action("codex", "undo")!.click())
  deck.redoRun.mockResolvedValueOnce({ ok: false, reason: "offline" })
  await act(async () => action("codex", "redo")!.click())
  expect(note()?.textContent).toBe(agentRunsCopy.redoFailed)
  expect(action("codex", "redo")?.hasAttribute("data-disabled")).toBe(false)
  await act(async () => void (await deck.redoRun("codex")))
  expect(action("codex", "undo")).not.toBeNull()
  expect(note()).toBeNull()
})
