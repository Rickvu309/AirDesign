import type { DeckId, SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterEach, expect, it, vi } from "vitest"
import { swapInto, swapTold } from "./screen-swap"

const node = doom.nodeId("s:1")
const asset = "ab".repeat(32)
const writes = [{ node, prop: "name", value: "Bills" }]
const swapped = { writes, whole: false, changed: 1, unsure: 0, added: [], gone: [], kept: [], lost: [] }

afterEach(() => vi.unstubAllGlobals())

function editor(answer: object) {
  const steps: string[] = []
  const pushed: unknown[] = []
  vi.stubGlobal("fetch", async (path: string, { body }: { body: string }) => {
    steps.push(`${path} ${(JSON.parse(body) as { node: string }).node}`)
    return new Response(JSON.stringify(answer))
  })
  const client = {
    deck: "deck1" as DeckId,
    saved: async () => {
      steps.push("saved")
      return true
    },
    push: (given: readonly doom.Write[]) => {
      pushed.push(given)
      return { ok: true, once: "a", saved: Promise.resolve() } as const
    },
  }
  return { steps, pushed, end: () => swapInto(client, node, asset, new AbortController().signal) }
}

it("saves what the person changed, asks for the new parts, and lands them as one edit", async () => {
  const { steps, pushed, end } = editor({ ok: true, ...swapped })
  expect(await end()).toBe("swapped")
  expect(steps).toEqual(["saved", "/decks/photo/swap s:1"])
  expect(pushed).toEqual([writes])
})

it.each([
  ["other", "elsewhere"],
  ["unsplit", "elsewhere"],
  ["waiting", "failed"],
])("changes nothing when the answer is %s", async (refusal, ended) => {
  const { pushed, end } = editor({ ok: false, refusal })
  expect(await end()).toBe(ended)
  expect(pushed).toEqual([])
})

it("counts what changed, and names at most three moves to look at", () => {
  const told = (more: Partial<SwappedScreen>) => swapTold({ ...swapped, writes: [], ...more })
  expect(told({ added: ["Row"], gone: ["Bar"] })).toContain("3")
  const names = told({ lost: ["Pay", "Send", "Card", "Menu", "Icon"] })
  expect(names).toContain("Pay, Send, Card")
  expect(names).not.toContain("Menu")
})
