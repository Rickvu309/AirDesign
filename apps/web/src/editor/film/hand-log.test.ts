import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { handLog } from "./hand-log"
import { edited, filmWith, kite, shot } from "./testing/film-file"

const ids = { Headline: "h:1", Card: "h:2", Name: "h:3" } as const
type Thing = keyof typeof ids
const id = (name: Thing) => ids[name] as doom.NodeId
const flat = { rotation: 0, flipH: false, flipV: false }
const words = (said: string) => doom.textFromMarkdown(said, "body")
const box = (x: number, y: number) => ({ x, y, w: 400, h: 100, ...flat })
const layer = (name: Thing, parent: string, more: Readonly<Record<string, unknown>>) => [
  { node: id(name), prop: "type", value: name === "Card" ? "frame" : "shape" },
  { node: id(name), prop: "name", value: name },
  { node: id(name), prop: "parent", value: { id: parent, at: doom.orderKeyBetween(null, null) } },
  ...Object.entries({ box: box(60, 36), ...more }).map(([prop, value]) => ({ node: id(name), prop, value })),
]

function opened() {
  const film = filmWith(shot)
  const [one] = doom.slidesOf(film)
  let now = edited(film, [
    ...layer("Headline", one!.id, { text: words("Orders by text") }),
    ...layer("Card", one!.id, { fills: [{ kind: "solid", color: { var: "accent1" } }] }),
    ...layer("Name", id("Card"), { text: words("Ana") }),
  ])
  let pending: readonly doom.Edit[] = []
  let count = 0
  const heard = new Set<() => void>()
  const client = {
    view: () => now,
    pending: () => pending,
    subscribe: (listener: () => void) => {
      heard.add(listener)
      return () => heard.delete(listener)
    },
  }
  const write = (kind: "person" | "agent", node: doom.NodeId, prop: string, value: unknown) =>
    push(kind, [{ node, prop, value, base: now.rev }])
  const push = (kind: "person" | "agent", given: readonly object[]) => {
    const writes = given as readonly doom.Write[]
    now = edited(now, writes)
    if (kind === "person") pending = [{ once: `hand${String((count += 1))}`, author: { kind, id: "me" }, writes }]
    for (const each of heard) each()
    pending = []
    for (const each of heard) each()
  }
  const log = handLog(client)
  const deck = (prop: string, value: unknown) => write("person", doom.deckNode(now)!.id, prop, value)
  return {
    deck,
    airaDeck: (prop: string, value: unknown) => write("agent", doom.deckNode(now)!.id, prop, value),
    view: () => now,
    write,
    push,
    log,
    hand: (thing: Thing, prop: string, value: unknown) => write("person", id(thing), prop, value),
    aira: (thing: Thing, prop: string, value: unknown) => write("agent", id(thing), prop, value),
  }
}

it("tells what a person moved, typed, coloured and deleted, from its old to its new value, once", () => {
  const { log, hand } = opened()
  const say = () => {
    const said = log.say()
    log.heard()
    return said
  }
  expect(say()).toBeUndefined()
  hand("Headline", "box", box(150, 36))
  hand("Headline", "box", box(150, 60))
  hand("Headline", "text", words("Orders by phone"))
  hand("Card", "fills", [{ kind: "solid", color: { var: "accent2" } }])
  const said = say()
  expect(said).toContain('h:1 ("Orders by text"): x 60 to 150, y 36 to 60, words "Orders by text" to "Orders by phone"')
  expect(said).toMatch(/h:2 \("Card"\): fills .*accent1.* to .*accent2/u)
  expect(say()).toBeUndefined()
  hand("Name", "text", words("Lan"))
  hand("Card", "parent", null)
  expect(say()).toMatch(/h:2 \("Card"\): deleted, with all that was still in it\.$/u)
})

it("leaves out what the person took back, and what Aira changed since", () => {
  const { log, hand, aira } = opened()
  aira("Headline", "box", box(0, 0))
  hand("Headline", "box", box(150, 60))
  hand("Headline", "box", box(0, 0))
  hand("Card", "box", box(500, 60))
  aira("Card", "box", box(60, 36))
  expect(log.say()).toBeUndefined()
})

it("says it again until Aira has answered, with what came since and as the film is now", () => {
  const { log, hand, aira } = opened()
  hand("Headline", "box", box(150, 36))
  const first = log.say()
  expect(log.say()).toBe(first)
  hand("Card", "box", box(500, 36))
  expect(log.say()).toMatch(/x 60 to 150; h:2 \("Card"\): x 60 to 500\.$/u)
  aira("Headline", "box", box(60, 36))
  expect(log.say()).toMatch(/you did not\. h:2 \("Card"\): x 60 to 500\.$/u)
  log.heard()
  expect(log.say()).toBeUndefined()
})

it("keeps what came after her request, when she answers that one", () => {
  const { log, hand } = opened()
  hand("Headline", "box", box(150, 36))
  log.say()
  hand("Card", "box", box(500, 36))
  log.heard()
  expect(log.say()).toMatch(/you did not\. h:2 \("Card"\): x 60 to 500\.$/u)
})

it("tells of the music, and not of the name and the photos the app itself puts in the file", () => {
  const { log, deck } = opened()
  deck("name", "this is Loafcall")
  deck("film.material.photo-1", kite)
  expect(log.say()).toBeUndefined()
  deck("film.level.music", 0.2)
  expect(log.say()).toMatch(/level\.music none to 0\.2\.$/u)
})

it("tells only the part of a thing the person changed, when Aira or the app changes another part", () => {
  const { log, deck, hand, aira, airaDeck } = opened()
  deck("film.level.music", 0.2)
  deck("film.material.photo-1", kite)
  airaDeck("film.bpm", 90)
  deck("film.level.music", 0.3)
  hand("Card", "box", box(500, 36))
  aira("Card", "box", { ...box(500, 36), w: 700 })
  const said = log.say()
  expect(said).toMatch(/level\.music none to 0\.3; h:2 \("Card"\): x 60 to 500\.$/u)
})

it("tells what was changed in a shot of photos", () => {
  const { log, view, write } = opened()
  const frame = "f:0" as doom.NodeId
  const origin = doom.propOf(view().nodes.get(frame), "origin")
  write("person", frame, "origin", { ...origin, props: { ...shot, beats: 8 } })
  expect(log.say()).toMatch(/beats 4 to 8\.$/u)
})

it("gives the old value whole enough to go back to: long words, one bold word, the place in the order", () => {
  const { log, hand, view } = opened()
  const long =
    "Every order your bakery takes before the shop opens lands in one list, sorted by the hour it has to be ready."
  hand("Headline", "text", words(long))
  log.say()
  log.heard()
  hand("Headline", "text", words("Short"))
  hand("Name", "text", words("**An**a"))
  const last = doom.childrenOf(view(), doom.slidesOf(view())[0]!.id).at(-1)!
  const { id: over, at } = doom.parentOf(last)!
  hand("Headline", "parent", { id: over, at: doom.orderKeyBetween(at, null) })
  const said = log.say()
  expect(said).toContain(`words ${JSON.stringify(long)} to "Short"`)
  expect(said).toMatch(/its place, was right after \S+ in \S+/u)
  expect(said).toMatch(/h:3 \("Ana"\): .*bold/u)
  hand("Name", "text", words(`${"a".repeat(88)}${"\u{1f600}".repeat(9)}`))
  expect(log.say()).not.toMatch(/\p{Surrogate}/u)
})

it("tells of an added thing once, without a line for each part in it", () => {
  const { log, view, push } = opened()
  const at = doom.orderKeyBetween(null, null)
  push("person", [
    { node: "new:1", prop: "type", value: "frame" },
    { node: "new:1", prop: "name", value: "Badge" },
    { node: "new:1", prop: "parent", value: { id: doom.slidesOf(view())[0]!.id, at } },
    { node: "new:1", prop: "box", value: box(0, 0) },
    ...layer("Name", "new:1", {}).map((each) => ({ ...each, node: "new:2" })),
  ])
  expect(log.say()).toMatch(/you did not\. new:1 \("Badge"\): added, with all that is in it\.$/u)
})

it("never tells Aira's own change as the person's, when both touch one thing", () => {
  const { log, hand, aira } = opened()
  hand("Name", "box", box(150, 36))
  aira("Name", "box", box(700, 500))
  hand("Name", "box", box(700, 520))
  expect(log.say()).toMatch(/you did not\. h:3 \("Ana"\): y 500 to 520\.$/u)
})

it("tells a list, a place in the box, a wider bold part and a small change of a number", () => {
  const { log, hand, aira } = opened()
  aira("Name", "text", words("**An** and Bo"))
  aira("Name", "opacity", 0.85)
  hand("Name", "text", words("**An and** Bo"))
  hand("Name", "opacity", 0.9)
  hand("Headline", "text", { ...words("Orders by text"), paras: [{ list: "bullet" }], alignV: "bottom" })
  const said = log.say()
  expect(said).toMatch(/spans .*bold.*, opacity 0\.85 to 0\.9/u)
  expect(said).toMatch(/paras \{\} to \{"list":"bullet"\}, alignV .* to "bottom"/u)
})

it("keeps what was taken out of a deleted frame, and says where a moved thing was", () => {
  const { log, hand, view, push } = opened()
  hand("Name", "text", words("Lan"))
  const at = doom.orderKeyBetween(null, null)
  push("person", [
    { node: "h:3", prop: "parent", value: { id: doom.slidesOf(view())[0]!.id, at } },
    { node: "h:2", prop: "parent", value: null },
  ])
  const said = log.say()
  expect(said).toContain('h:3 ("Ana"): words "Ana" to "Lan", its place, was the first in h:2')
  expect(said).toContain('h:2 ("Card"): deleted, with all that was still in it')
})
