import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { splitDeck } from "./testing/split-deck.js"
import { splitScreen } from "./testing/split-screen.js"

const line = splitScreen.find((part) => part.kind === "words")!
const icon = splitScreen.find((part) => part.kind === "picture")!
type Box = readonly [x: number, y: number, w: number, h: number]
const boxOf = ([x, y, w, h]: Box) => ({ x, y, w, h })
const says = (text: string, box: Box) =>
  ({ ...line, parent: 0, name: text, text, size: 34, baseline: box[1] + 30, box: boxOf(box) }) as SplitPart
const drawn = (name: string, box: Box) => ({ ...icon, parent: 0, name, box: boxOf(box) }) as SplitPart

const [width, height] = [1170, 2532]
const bar = (time: string) => [
  says(time, [120, 60, 90, 34]),
  drawn("Signal", [850, 70, 56, 38]),
  drawn("Battery", [1000, 70, 80, 40]),
]
const title = says("Good morning", [60, 200, 500, 60])
const row = (text: string, y: number) => says(text, [60, y, 500, 60])
const list = [row("Water the fern", 700), row("Turn the basil", 800), row("Feed the cactus", 1000)]
const half = drawn("Photo", [60, 290, 1050, 180])
const message = [
  drawn("Banner", [20, 140, 1130, 160]),
  says("Mum", [200, 185, 100, 34]),
  says("now", [1050, 190, 60, 30]),
  says("Call me", [200, 235, 400, 34]),
]

const screen = (parts: readonly SplitPart[]) => {
  const page = { ...splitScreen[0]!, box: { x: 0, y: 0, w: width, h: height } } as SplitPart
  const layers = [page, ...parts.map((part, at) => ({ ...part, id: at + 1 }) as SplitPart)]
  return { ok: true, width, height, clear: false, layers } as const
}

type Deck = Awaited<ReturnType<typeof splitDeck>>

async function phoneIn(deck: Deck, was: readonly SplitPart[], h = 1017) {
  deck.later.push(screen(was))
  const fill = `{ image: "brand:figma.com", fit: "fill" }`
  const made = await deck.run(
    `split({ target: insert({ parent: slide, kind: "picture", name: "Phone", fill: ${fill}, box: { x: 700, y: 20, w: 470, h: ${h} } }) })`,
  )
  return made.result.id as string
}

function shownIn(view: doom.Doom, from: string, isShown = true): string[] {
  return doom.childrenOf(view, from as doom.NodeId).flatMap((node) => {
    const isSeen = isShown && doom.propOf(node, "hidden") !== true
    const text = doom.propOf(node, "text")?.chars
    return [...(isSeen && text !== undefined ? [text] : []), ...shownIn(view, node.id, isSeen)]
  })
}

async function swapping(was: readonly SplitPart[], now: readonly SplitPart[], between = "") {
  const deck = await splitDeck(undefined, { width, height })
  const target = await phoneIn(deck, was)
  if (between !== "") await deck.run(between.replace("BAR", deck.named("Status bar").id))
  deck.later.push(screen(was), screen(now))
  const answer = await deck.run(`split({ target: "${target}", image: "brand:figma.com" })`)
  const names = doom.descendantsOf(deck.fold(), target as doom.NodeId).map((node) => doom.propOf(node, "name"))
  return { answer, shown: shownIn(deck.fold(), target), names }
}

const app = [title, half, ...list]

const covering = (rows: readonly SplitPart[]) => [...bar("9:41"), half, ...message, ...rows]

it("changes nothing when a message lies over the new screenshot, and asks for one without it", async () => {
  const { answer, shown, names } = await swapping(
    [...bar("9:07"), ...app],
    covering([row("Water the ivy", 700), ...list.slice(1)]),
  )
  expect(answer).toMatchObject({ ok: false, refusal: "covered" })
  expect(answer.note).toContain('"Message from Mum" lies over the new screenshot')
  expect(shown).toEqual(["Good morning", "Water the fern", "Turn the basil", "Feed the cactus"])
  expect(names).not.toContain("Message from Mum")
})

it("takes a new screenshot whose message lies outside the part that the film shows", async () => {
  const deck = await splitDeck(undefined, { width, height })
  const target = await phoneIn(deck, [...bar("9:07"), ...app], 508)
  deck.later.push(screen([...bar("9:07"), ...app]), screen(covering([row("Water the ivy", 700), ...list.slice(1)])))
  expect((await deck.run(`split({ target: "${target}", image: "brand:figma.com" })`)).ok).toBe(true)
  expect(shownIn(deck.fold(), target)).toEqual(["Water the ivy", "Turn the basil", "Feed the cactus"])
})

it("takes the old message away with its screenshot, and shows its name where the app now does", async () => {
  const now = [...bar("9:41"), ...app, row("Mum", 1200)]
  const { answer, shown, names } = await swapping([...bar("9:07"), half, ...message, ...list], now)
  expect(shown.toSorted()).toEqual([title, ...list, row("Mum", 1200)].map(({ name }) => name).toSorted())
  expect(names).not.toContain("Message from Mum")
  expect(answer.result).not.toHaveProperty("out")
})

it("hides a phone's bar that only the new screenshot has, and doesn't call it new", async () => {
  const { answer, shown, names } = await swapping(app, [...bar("9:41"), ...app])
  expect(shown).toEqual(["Good morning", "Water the fern", "Turn the basil", "Feed the cactus"])
  expect(names).toContain("Status bar")
  expect(answer.result.added).toEqual([])
})

it("doesn't ask to check a word in the phone's own bar, which nobody sees", async () => {
  const network = (text: string) =>
    ({ ...drawn("Network", [920, 70, 60, 34]), role: "words", text, unsure: true }) as SplitPart
  const sure = says("LTE", [920, 70, 60, 34])
  for (const was of [network("4G"), sure]) {
    const { result } = (await swapping([...bar("9:07"), was, ...app], [...bar("9:41"), network("LTE"), ...app])).answer
    expect(result).not.toHaveProperty("unsure")
    expect(result).not.toHaveProperty("left")
  }
})

it("keeps a phone's bar that was asked for, with its new time", async () => {
  const { shown } = await swapping(
    [...bar("9:07"), ...app],
    [...bar("9:41"), ...app],
    `update({ target: "BAR", hidden: false })`,
  )
  expect(shown).toContain("9:41")
})

it("names a card that comes with the new screenshot and may be a message", async () => {
  const priced = [...list, says("€12", [900, 700, 80, 34]), says("€9", [900, 800, 60, 34])]
  const { answer } = await swapping([...bar("9:07"), title, ...priced], [...bar("9:41"), ...message, ...priced])
  expect(answer.result.note).toContain('from "Mum", may be a message')
})

const priced = [...list, says("\u20ac12", [900, 700, 80, 34]), says("\u20ac9", [900, 800, 60, 34])]
const maybe = [...bar("9:41"), ...message, ...priced]

it.each([
  ["hidden", (id: string) => `update({ target: "${id}", hidden: true })`],
  ["rewritten", (id: string) => `update({ target: "${id}", text: "Hello" })`],
])("takes a card that was perhaps a message away with its screenshot, after a line was %s", async (_, edit) => {
  const clean = [...bar("9:07"), title, ...priced]
  const deck = await splitDeck(undefined, { width, height })
  const target = await phoneIn(deck, clean)
  await deck.run(edit(deck.named("Good morning").id))
  for (const screens of [
    [clean, maybe],
    [maybe, clean],
  ]) {
    deck.later.push(...screens.map(screen))
    expect((await deck.run(`split({ target: "${target}", image: "brand:figma.com" })`)).ok).toBe(true)
  }
  const shown = shownIn(deck.fold(), target)
  expect(shown).toEqual(expect.arrayContaining(priced.map(({ name }) => name)))
  for (const { name } of [title, ...message]) expect(shown).not.toContain(name)
})

it("names a card again that may be a message when the last one from the same sender was left out", async () => {
  const sure = covering(priced)
  const { answer } = await swapping(sure, maybe)
  expect(answer.result.note).toContain('from "Mum", may be a message')
})

it("names a second card from the same sender when it says something else", async () => {
  const other = [...bar("9:41"), ...message.slice(0, 3), says("Bring the key", [200, 235, 400, 34]), ...priced]
  expect((await swapping(maybe, other)).answer.result.note).toContain('from "Mum", may be a message')
  expect((await swapping(maybe, maybe)).answer.result).not.toHaveProperty("note")
})

it("keeps a line hidden that stood half under a card that was perhaps a message", async () => {
  const under = [says("Tom Reed", [200, 310, 200, 34]), says("See you", [200, 360, 160, 34])]
  const half = { ...drawn("Edge", [190, 335, 220, 12]), text: "Tom Reed" } as SplitPart
  const card = [drawn("Banner", [20, 140, 1130, 200]), ...message.slice(1), half, ...under, ...priced]
  const deck = await splitDeck(undefined, { width, height })
  const target = await phoneIn(deck, card)
  await deck.run(`update({ target: "${deck.named("Tom Reed").id}", hidden: true })`)
  deck.later.push(screen(card), screen([title, half, ...under, ...priced]))
  expect((await deck.run(`split({ target: "${target}", image: "brand:figma.com" })`)).ok).toBe(true)
  const shown = shownIn(deck.fold(), target)
  expect(shown).toContain("Good morning")
  expect(shown).not.toContain("Tom Reed")
})
