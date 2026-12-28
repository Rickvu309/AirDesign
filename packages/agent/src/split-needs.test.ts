import { expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { splitDeck } from "./testing/split-deck.js"
import { splitScreen } from "./testing/split-screen.js"

const line = splitScreen.find((part) => part.kind === "words")!
const icon = splitScreen.find((part) => part.kind === "picture")!
type Box = readonly [x: number, y: number, w: number, h: number]
const boxOf = ([x, y, w, h]: Box) => ({ x, y, w, h })
const says = (text: string, box: Box) => ({ ...line, parent: 0, name: text, text, size: 34, box: boxOf(box) })
const drawn = (name: string, box: Box) => ({ ...icon, parent: 0, name, box: boxOf(box) })

async function splitting(size: readonly [number, number], parts: readonly object[], more = {}) {
  const [width, height] = size
  const deck = await splitDeck()
  const id = await deck.insert()
  const page = { ...splitScreen[0]!, box: { x: 0, y: 0, w: width, h: height } }
  const layers = [page, ...parts.map((part, at) => ({ ...part, id: at + 1 }) as SplitPart)]
  deck.later.push({ ok: true, width, height, clear: false, layers, ...more })
  const answer = await deck.run(`split({ target: "${id}" })`)
  return { ...deck, id, answer }
}

const phone = [1170, 2532] as const
const bar = [says("9:07", [120, 60, 90, 34]), drawn("Signal", [850, 70, 56, 38]), drawn("Battery", [1000, 70, 80, 40])]
const app = [says("Good morning", [60, 500, 500, 60]), says("Water the fern", [60, 700, 500, 60])]

it("refuses a tilted photo of a screen, changes nothing, and tells what to ask for and what it reads", async () => {
  const { answer, names, fold, id } = await splitting(phone, app, { trouble: "angled" })
  expect(answer.ok).toBe(false)
  expect(answer.note).toContain("Ask the person for the screenshot itself")
  expect(answer.note).toContain("Water the fern")
  expect(fold().nodes.has(id as never)).toBe(true)
  expect(names(id as never)).toEqual([])
})

it.each([
  ["photo", "photo of a screen"],
  ["small", "original file"],
])("splits a %s picture and says first what would be better", async (trouble, told) => {
  const { answer } = await splitting(phone, app, { trouble })
  expect(answer.ok).toBe(true)
  expect(answer.result.note.split(". ").slice(0, 2).join(". ")).toContain(told)
})

it("keeps a phone's clock, signal and battery together in one group", async () => {
  const { answer, named, names } = await splitting(phone, [...bar, ...app])
  expect(names(named("Status bar").id)).toEqual(["9:07", "Signal", "Battery"])
  expect(answer.result.note).toContain("Status bar")
  expect(answer.result.note).not.toContain("lie over")
})

it("keeps what stands under the clock's own line out of the phone's bar", async () => {
  const head = [drawn("Menu", [40, 125, 40, 36]), drawn("Search", [1080, 125, 40, 36])]
  const { named, names } = await splitting(phone, [...bar, ...head, ...app])
  expect(names(named("Status bar").id)).toEqual(["9:07", "Signal", "Battery"])
})

it("leaves a clock on a wide page alone", async () => {
  const { answer } = await splitting([1440, 900], [says("9:07", [60, 20, 60, 20]), drawn("Bell", [1300, 20, 20, 20])])
  expect(JSON.stringify(answer.result)).not.toContain("Status bar")
})

it("tells of a message over the app, and names its phone number as private", async () => {
  const over = [
    drawn("Banner", [20, 140, 1130, 160]),
    says("Mum", [200, 185, 100, 34]),
    says("now", [1050, 190, 60, 30]),
    says("Call 0412 555 019", [200, 235, 400, 34]),
  ]
  const tabs = drawn("Tabs", [20, 2350, 1130, 160])
  const { answer, named } = await splitting(phone, [...bar, ...over, ...app, tabs])
  expect(answer.result.note).toContain('from "Mum"')
  expect(answer.result.private).toEqual([`${named("Call 0412 555 019").id} "Call 0412 555 019": a phone number`])
})

it("doesn't take a chat list's first row for a message over the app", async () => {
  const row = [
    drawn("Face", [40, 180, 90, 90]),
    says("Tove Lind", [160, 185, 200, 34]),
    says("now", [1050, 190, 60, 30]),
  ]
  const { answer } = await splitting(phone, [...bar, ...row, ...app])
  expect(answer.result.note).not.toContain("lie over")
})

it("says which edge cuts words off", async () => {
  const cut = [says("Dec", [0, 200, 40, 20]), says("Paid", [1380, 300, 60, 20]), says("Whole", [300, 400, 90, 20])]
  const { answer } = await splitting([1440, 900], cut)
  expect(answer.result.note).toContain('left edge: "Dec"')
  expect(answer.result.note).toContain('right edge: "Paid"')
  expect(answer.result.note).not.toContain("Whole")
})

it("puts the slivers of a row cut off at the bottom into one group", async () => {
  const slivers = [100, 130, 160, 190].map((x, at) => drawn(`Sliver ${String(at)}`, [x, 897, 20, 3]))
  const { named, names } = await splitting([1440, 900], [says("Whole", [300, 400, 90, 20]), ...slivers])
  expect(names(named("Cut row").id)).toHaveLength(4)
})

it("doesn't take the first of a list of cards for a message over the app", async () => {
  const card = (y: number) => [
    drawn("Card", [30, y, 1110, 170]),
    says("Tove Lind", [160, y + 30, 200, 34]),
    says(y < 300 ? "now" : "5 min", [y < 300 ? 1050 : 1020, y + 35, y < 300 ? 60 : 90, 30]),
  ]
  const { answer } = await splitting(phone, [...bar, ...card(150), ...card(340), ...card(530), ...app])
  expect(answer.result.note).not.toContain("lie over")
})
