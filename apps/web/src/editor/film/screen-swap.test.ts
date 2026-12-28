import type { DeckId, SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterEach, expect, it, vi } from "vitest"
import { stillTrue, swapInto, swapNotes, withNotes } from "./screen-swap"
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

const part = (name: string, at = 1) => ({ node: doom.nodeId(`s:${String(at)}`), name })
const notes = (more: Partial<SwappedScreen>) => swapNotes({ ...swapped, writes: [], ...more })

it("has nothing to say when parts only changed", () => {
  expect(notes({ changed: 6, kept: ["Halden"], gone: ["Bar"] })).toEqual([])
})

it("names what is new, leads to it, and names at most three", () => {
  const [note, ...more] = notes({ added: [part("Pell Studio, €950", 4), part("", 5)] })
  expect(note).toMatchObject({ act: "look", nodes: ["s:4", "s:5"] })
  expect(note!.text).toContain("Pell Studio, €950")
  expect(more).toEqual([])
  const names = ["Pay", "Send", "Card", "Menu"].map((name, at) => part(name, at))
  expect(notes({ added: names })[0]!.text).not.toContain("Menu")
})

it("offers to bring back what stays hidden, and gives what to check a note of its own", () => {
  const all = notes({ out: [part("€430", 2)], check: [part("Invoice 118", 3)], added: [part("Moss Tin", 4)] })
  expect(all.map(({ act, nodes }) => [act, ...nodes])).toEqual([
    ["look", "s:4"],
    ["back", "s:2"],
    ["look", "s:3"],
  ])
  expect(all[1]!.text).toContain("€430")
  expect(all[2]!.text).toContain("Invoice 118")
})

it("puts at most three names in one offer to bring back, and each offer brings back only what it names", () => {
  const names = ["Tom Reed", "€480", "Paid", "Paid", "Late"]
  const [first, second, ...more] = notes({ out: names.map((name, at) => part(name, at)) })
  expect([first!.nodes, second!.nodes]).toEqual([["s:0", "s:1", "s:2", "s:3"], ["s:4"]])
  expect(first!.text).not.toContain("Late")
  expect(second!.text).toContain("Late")
  expect(more).toEqual([])
})

it("offers to bring back a hidden picture that has no words", () => {
  const [note] = notes({ out: [part("", 7)] })
  expect(note).toMatchObject({ act: "back", nodes: ["s:7"] })
})

const layer = doom.nodeId("first:2")
const offer = { text: "€480", act: "back", nodes: [layer] } as const

it("takes a note away once it is no longer true", () => {
  const hidden = edited(film, [{ node: layer, prop: "hidden", value: true }])
  expect(stillTrue(hidden, [offer])).toEqual([offer])
  expect(stillTrue(film, [offer])).toEqual([])
  const [look, gone] = [
    { text: "Pell", act: "look", nodes: [layer] },
    { text: "Bar", act: "read", nodes: [layer] },
  ] as const
  expect(stillTrue(film, [look, gone])).toEqual([look])
  const without = edited(film, [{ node: layer, prop: "parent", value: null }])
  expect(stillTrue(without, [look, gone])).toEqual([gone])
})

it("keeps an unanswered offer when another screenshot is swapped, and tells nothing twice", () => {
  const look = { text: "Pell", act: "look", nodes: [node] } as const
  expect(
    withNotes(
      [
        { ...offer, opens: true },
        { ...look, text: "Moss" },
      ],
      [look],
    ),
  ).toEqual([look, offer])
  expect(withNotes([offer], [{ ...offer, text: "€520" }])).toEqual([{ ...offer, text: "€520" }])
})
