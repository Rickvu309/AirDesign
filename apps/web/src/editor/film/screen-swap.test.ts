import type { DeckId, SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterEach, expect, it, vi } from "vitest"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { notesNow, noteText, type SwapNote, swapInto, swapNotes, withNotes, withoutParts } from "./screen-swap"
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

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function editor(answer: object, moved?: doom.Doom, on = node) {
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
  return { steps, pushed, end: () => swapInto(client, on, asset, new AbortController().signal, () => {}) }
}

it("saves what the person changed, asks for the new parts, and lands them as one edit", async () => {
  const { steps, pushed, end } = editor({ ok: true, ...swapped })
  expect(await end()).toBe("swapped")
  expect(steps).toEqual(["saved", "/decks/photo/swap s:1"])
  expect(pushed).toEqual([writes])
})

it.each(["out", "maybe"] as const)("says that a message lay over the new screenshot: %s", async (message) => {
  const said = vi.spyOn(toast, "refusal")
  await editor({ ok: true, ...swapped, message }).end()
  expect(said.mock.calls.join()).toContain(filmCopy.screens.message[message])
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

it("asks for the screenshot without the message when that hides what the app changed", async () => {
  const said = vi.spyOn(toast, "refusal")
  const { pushed, end } = editor({ ok: false, refusal: "covered" })
  await end()
  expect(said.mock.calls.join()).toContain(filmCopy.screens.covered)
  expect(pushed).toEqual([])
})

it("asks again when something was hidden while the answer was on its way", async () => {
  const card = doom.nodeId("first:2")
  const hidden = edited(film, [{ node: card, prop: "hidden", value: true }])
  const { steps, pushed, end } = editor({ ok: true, ...swapped }, hidden, card)
  expect(await end()).toBe("swapped")
  expect(steps).toEqual(["saved", "/decks/photo/swap first:2", "saved", "/decks/photo/swap first:2"])
  expect(pushed).toEqual([writes])
})

const wordsOf = (chars: string) => ({
  chars,
  spans: [{ end: chars.length, size: 20 }],
  paras: [{}],
  style: "body",
  resize: "fixed",
  alignV: "top",
})
const layers = [1, 2, 3, 4, 5].map((at) => doom.nodeId(`words:${String(at)}`))
const keys = layers.reduce<doom.OrderKey[]>((made) => [...made, doom.orderKeyBetween(made.at(-1) ?? null, null)], [])
const page = edited(
  film,
  layers.flatMap((id, at) => [
    { node: id, prop: "type", value: "shape" },
    { node: id, prop: "parent", value: { id: "first:1", at: keys[at] } },
    { node: id, prop: "geometry", value: { kind: "rect" } },
    { node: id, prop: "text", value: wordsOf(`Line ${String(at)}`) },
  ]),
)
const part = (name: string, at = 1) => ({ node: layers[at]!, name })
const hiding = edited(
  page,
  layers.map((id) => ({ node: id, prop: "hidden", value: true })),
)
const notes = (more: Partial<SwappedScreen>, view = hiding) => swapNotes(view, { ...swapped, ...more })
const nodesOf = (all: readonly SwapNote[]) => all.map(({ kind, parts }) => [kind, ...parts.map(({ node }) => node)])

it("has nothing to say when parts only changed", () => {
  expect(notes({ changed: 6, kept: ["Halden"], gone: ["Bar"] })).toEqual([])
})

it("names what is new, leads to it, and names at most three", () => {
  const all = notes({ added: [part("Pell Studio, €950", 3), part("", 4)] })
  expect(nodesOf(all)).toEqual([["added", layers[3], layers[4]]])
  expect(noteText(all[0]!)).toContain("Pell Studio, €950")
  const names = ["Pay", "Send", "Card", "Menu"].map((name, at) => part(name, at))
  expect(noteText(notes({ added: names })[0]!)).not.toContain("Menu")
})

it("offers to bring back what stays hidden, and gives what to check a note of its own", () => {
  const all = notes({ out: [part("€430", 1)], check: [part("Invoice 118", 2)], added: [part("Moss Tin", 3)] })
  expect(nodesOf(all)).toEqual([
    ["added", layers[3]],
    ["out", layers[1]],
    ["check", layers[2]],
  ])
  expect(noteText(all[1]!)).toContain("€430")
  expect(noteText(all[2]!)).toContain("Invoice 118")
})

it("puts at most three names in one offer to bring back, and each offer brings back only what it names", () => {
  const all = notes({ out: ["Tom Reed", "€480", "Paid", "Paid", "Late"].map((name, at) => part(name, at)) })
  expect(nodesOf(all)).toEqual([
    ["out", ...layers.slice(0, 4)],
    ["out", layers[4]],
  ])
  expect(noteText(all[0]!)).not.toContain("Late")
  expect(noteText(all[1]!)).toContain("Late")
})

it("offers to bring back a hidden picture that has no words", () => {
  expect(nodesOf(notes({ out: [part("", 2)] }))).toEqual([["out", layers[2]]])
})

it("keeps an offer for the names that are still hidden, and drops it with the last one", () => {
  const all = notes({ out: [part("Tom Reed", 1), part("€480", 2)] })
  expect(notesNow(hiding, all)).toEqual(all)
  const [left, ...more] = notesNow(edited(hiding, [{ node: layers[1], prop: "hidden", value: null }]), all)
  expect(noteText(left!)).toContain("€480")
  expect(noteText(left!)).not.toContain("Tom Reed")
  expect(more).toEqual([])
  expect(notesNow(page, all)).toEqual([])
})

it("says what a hidden layer reads now, when a later screenshot gave it other words", () => {
  const all = notes({ out: [part("Oak Works called", 1)] })
  const text = wordsOf("Tom Reed called")
  const [now] = notesNow(
    edited(hiding, [{ node: layers[1], prop: "text", value: text, base: hiding.nodes.get(layers[1]!)!.rev }]),
    all,
  )
  expect(noteText(now!)).toContain("Tom Reed called")
  expect(noteText(now!)).not.toContain("Oak Works")
})

it("names each of the hidden layers once their words are no longer the same", () => {
  const held = notes({ out: [0, 1, 2, 3].map((at) => part("Paid", at)) }, film)
  expect(nodesOf(held)).toHaveLength(1)
  const now = notesNow(hiding, held)
  expect(now.map(({ parts }) => parts.length)).toEqual([3, 1])
  expect(noteText(now[1]!)).toContain("Line 3")
  expect(withoutParts(held, now[1]!.parts)[0]!.parts).toHaveLength(3)
})

it("takes the note about lost moves away when the layers come back", () => {
  const without = edited(page, [{ node: layers[1], prop: "parent", value: null }])
  const lost = swapNotes(without, { ...swapped, lost: ["Bar"] }, [layers[1]!])
  expect(notesNow(without, lost)).toEqual(lost)
  expect(notesNow(page, lost)).toEqual([])
})

it("keeps an unanswered offer when another screenshot is swapped, and tells nothing twice", () => {
  const held = notes({ out: [part("Tom Reed", 1), part("€480", 2)], check: [part("Paid", 3)] })
  const fresh = notes({ out: [part("€520", 2)] })
  const all = withNotes(held, fresh)
  expect(nodesOf(all)).toEqual([
    ["out", layers[2]],
    ["out", layers[1]],
  ])
  expect(noteText(all[0]!)).toContain("€520")
})
