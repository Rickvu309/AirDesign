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

async function phoneIn(deck: Deck, was: readonly SplitPart[]) {
  deck.later.push(screen(was))
  const fill = `{ image: "brand:figma.com" }`
  const made = await deck.run(
    `split({ target: insert({ parent: slide, kind: "picture", name: "Phone", fill: ${fill}, box: { x: 700, y: 20, w: 470, h: 1017 } }) })`,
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

it("leaves a message on the new screenshot out, keeps what it covers, and says so", async () => {
  const now = [...bar("9:41"), half, ...message, row("Water the ivy", 700), ...list.slice(1)]
  const { answer, shown, names } = await swapping([...bar("9:07"), ...app], now)
  expect(answer.ok).toBe(true)
  expect(shown).toEqual(["Good morning", "Water the ivy", "Turn the basil", "Feed the cactus"])
  expect(names).not.toContain("Mum")
  expect(answer.result.note).toContain('"Message from Mum" lay over the new screenshot')
  expect(answer.result).not.toHaveProperty("left")
  expect(answer.result.added).toEqual([])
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

it("keeps a phone's bar that was asked for, with its new time", async () => {
  const { shown } = await swapping(
    [...bar("9:07"), ...app],
    [...bar("9:41"), ...app],
    `update({ target: "BAR", hidden: false })`,
  )
  expect(shown).toContain("9:41")
})

it.each([
  ["hidden", (id: string) => `update({ target: "${id}", hidden: true })`, []],
  ["removed", (id: string) => `remove({ target: "${id}" })`, []],
  ["rewritten", (id: string) => `update({ target: "${id}", text: "Hello" })`, ["Hello"]],
])("keeps what was %s so after a message came over it and went again", async (_, edit, kept) => {
  const [clean, covered] = [
    [...bar("9:07"), ...app],
    [...bar("9:41"), half, ...message, ...list],
  ]
  const deck = await splitDeck(undefined, { width, height })
  const target = await phoneIn(deck, clean)
  await deck.run(edit(deck.named("Good morning").id))
  const swap = async (...screens: (readonly SplitPart[])[]) => {
    deck.later.push(...screens.map(screen))
    return deck.run(`split({ target: "${target}", image: "brand:figma.com" })`)
  }
  await swap(clean, covered)
  await swap(covered, covered, clean)
  const { result } = await swap(covered, clean, clean)
  expect(result.added).toEqual([])
  expect(shownIn(deck.fold(), target)).toEqual([...kept, "Water the fern", "Turn the basil", "Feed the cactus"])
  expect(deck.names(target as doom.NodeId)).not.toContain("Screenshot under the message")
})

it("names a card that comes with the new screenshot and may be a message", async () => {
  const priced = [...list, says("€12", [900, 700, 80, 34]), says("€9", [900, 800, 60, 34])]
  const { answer } = await swapping([...bar("9:07"), title, ...priced], [...bar("9:41"), ...message, ...priced])
  expect(answer.result.note).toContain('from "Mum", may be a message')
})
