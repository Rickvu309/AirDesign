import type { DeckId, SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterEach, expect, it, vi } from "vitest"
import { swapInto, swapTold } from "./screen-swap"
import { edited, filmWith, layersWith, shot } from "./testing/film-file"

const node = doom.nodeId("s:1")
const film = layersWith(filmWith(shot), "first", 6)
const asset = "ab".repeat(32)
const writes = [{ node, prop: "name", value: "Bills" }]
const swapped = {
  writes,
  whole: false,
  changed: 1,
  unsure: 0,
  added: [],
  gone: [],
  kept: [],
  lost: [],
  out: [],
  check: [],
}

afterEach(() => vi.unstubAllGlobals())

function editor(answer: object, moved?: doom.Doom) {
  const steps: string[] = []
  const pushed: unknown[] = []
  vi.stubGlobal("fetch", async (path: string, { body }: { body: string }) => {
    steps.push(`${path} ${(JSON.parse(body) as { node: string }).node}`)
    return new Response(JSON.stringify(answer))
  })
  const client = {
    deck: "deck1" as DeckId,
    view: () => (moved !== undefined && steps.length > 1 ? moved : film),
    saved: async () => {
      steps.push("saved")
      return true
    },
    push: (given: readonly doom.Write[]) => {
      pushed.push(given)
      return { ok: true, once: "a", saved: Promise.resolve() } as const
    },
  }
  return { steps, pushed, end: () => swapInto(client, node, asset, new AbortController().signal, () => {}) }
}

it("saves what the person changed, asks for the new parts, and lands them as one edit", async () => {
  const { steps, pushed, end } = editor({ ok: true, ...swapped })
  expect(await end()).toBe("swapped")
  expect(steps).toEqual(["saved", "/decks/photo/swap s:1"])
  expect(pushed).toEqual([writes])
})

it("leaves a layer where the person put it while the answer was on its way", async () => {
  const [layer, box] = [doom.nodeId("first:2"), doom.propOf(film.nodes.get(doom.nodeId("first:2")), "box")!]
  const given = [
    { node: layer, prop: "box", value: { ...box, y: box.y + 40 } },
    { node: layer, prop: "opacity", value: 0.5 },
  ]
  const dragged = edited(film, [{ node: layer, prop: "box", value: { ...box, x: box.x + 90 } }])
  const { pushed, end } = editor({ ok: true, ...swapped, writes: given }, dragged)
  expect(await end()).toBe("swapped")
  expect(pushed).toEqual([given.slice(1)])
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
  const told = (more: Partial<SwappedScreen>) => swapTold({ ...swapped, writes: [], ...more }).join(" ")
  expect(told({ added: ["Row"], gone: ["Bar"] })).toContain("3")
  const names = told({ lost: ["Pay", "Send", "Card", "Menu", "Icon"] })
  expect(names).toContain("Pay, Send, Card")
  expect(names).not.toContain("Menu")
})

it("says what it left out, what to check and what is new, in that order and never more than two of them", () => {
  const all = { out: ["€430"], check: [{ node, name: "Invoice 118" }], added: ["Moss Tin"], kept: ["Halden"] }
  const lines = swapTold({ ...swapped, writes: [], ...all })
  expect(lines).toHaveLength(3)
  expect(lines[1]).toContain("€430")
  expect(lines[2]).toContain("Invoice 118")
  expect(swapTold({ ...swapped, writes: [], added: ["Moss Tin"] })[1]).toContain("Moss Tin")
})
