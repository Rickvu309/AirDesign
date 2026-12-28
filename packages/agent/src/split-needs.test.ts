import * as doom from "@airdesign/doom"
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
  const isHidden = (name: string) => doom.propOf(deck.fold().nodes.get(deck.named(name).id), "hidden") === true
  return { ...deck, id, answer, isHidden }
}

const phone = [1170, 2532] as const
const bar = [says("9:07", [120, 60, 90, 34]), drawn("Signal", [850, 70, 56, 38]), drawn("Battery", [1000, 70, 80, 40])]
const app = [says("Good morning", [60, 500, 500, 60]), says("Water the fern", [60, 700, 500, 60])]

it("refuses a tilted photo of a screen, changes nothing, and tells what to ask for and what it reads", async () => {
  const { answer, names, fold, id } = await splitting(phone, app, { trouble: "angled" })
  expect(answer.ok).toBe(false)
  expect(answer.note).toContain("ask for the screenshot itself")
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

it("leaves a photo of a laptop on a desk whole and asks for the screenshot, though a line on it can be read", async () => {
  const room = drawn("Picture", [0, 0, 2400, 1600])
  const scraps = [{ ...drawn("Words", [900, 700, 300, 20]), text: "font-style" }, says("272", [900, 760, 40, 20])]
  for (const parts of [[room], [room, ...scraps]]) {
    const { answer, names, id } = await splitting([2400, 1600], parts)
    expect(answer.ok).toBe(false)
    expect(answer.note).toContain("ask for the screenshot itself")
    expect(names(id as never)).toEqual([])
  }
})

it("takes a screenshot apart that is mostly a map, with its search field and its button on top", async () => {
  const field = { ...splitScreen[0]!, parent: 0, box: boxOf([20, 20, 700, 60]) }
  const { answer } = await splitting(phone, [
    drawn("Map", [0, 100, 1170, 2432]),
    field,
    says("Search", [40, 30, 90, 34]),
  ])
  expect(answer.ok).toBe(true)
})

it("keeps a phone's clock, signal and battery together in one group", async () => {
  const { answer, named, names, isHidden } = await splitting(phone, [...bar, ...app])
  expect(names(named("Status bar").id)).toEqual(["9:07", "Signal", "Battery"])
  expect(isHidden("Status bar")).toBe(true)
  expect(answer.result.note).toContain(`update({ target: "${named("Status bar").id}", hidden: false })`)
  expect(answer.result.note).not.toContain("message")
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

const over = [
  drawn("Banner", [20, 140, 1130, 160]),
  says("Mum", [200, 185, 100, 34]),
  says("now", [1050, 190, 60, 30]),
  says("Call 0412 555 019", [200, 235, 400, 34]),
]
const tabs = drawn("Tabs", [20, 2350, 1130, 160])

it("leaves out a message that lies over the app, says so, and asks for nothing in it", async () => {
  const doubtful = { ...drawn("Words 1", [200, 270, 300, 20]), role: "words", text: "See you", unsure: true }
  const half = drawn("Photo", [60, 290, 1050, 180])
  const { answer, names, named, isHidden } = await splitting(phone, [...bar, half, ...over, doubtful, ...app, tabs])
  expect(isHidden("Message from Mum")).toBe(true)
  expect(names(named("Message from Mum").id)).toEqual(["Banner", "Mum", "now", "Call 0412 555 019", "Words 1"])
  expect(answer.result.note).toContain('left out too: "Message from Mum" is hidden')
  expect(answer.result).not.toHaveProperty("private")
  expect(answer.result).not.toHaveProperty("unsure")
  expect(isHidden("Photo")).toBe(false)
})

it("keeps a card at the top that may be the app's own, and names it and what is private in it", async () => {
  const { answer, named, isHidden } = await splitting(phone, [...bar, ...over, ...app, tabs])
  expect(isHidden("Mum")).toBe(false)
  expect(answer.result.note).toContain('from "Mum", may be a message')
  expect(answer.result.private).toEqual([`${named("Call 0412 555 019").id} "Call 0412 555 019": a phone number`])
})

it("doesn't take a chat list's first row for a message over the app", async () => {
  const row = [
    drawn("Face", [40, 180, 90, 90]),
    says("Tove Lind", [160, 185, 200, 34]),
    says("now", [1050, 190, 60, 30]),
  ]
  const { answer } = await splitting(phone, [...bar, ...row, ...app])
  expect(answer.result.note).not.toContain("message")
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

it("keeps the first of a list of cards on the screen, and only says that it may be a message", async () => {
  const card = (y: number) => [
    drawn("Card", [30, y, 1110, 170]),
    says("Tove Lind", [160, y + 30, 200, 34]),
    says(y < 300 ? "now" : "5 min", [y < 300 ? 1050 : 1020, y + 35, y < 300 ? 60 : 90, 30]),
  ]
  const { answer } = await splitting(phone, [...bar, ...card(150), ...card(340), ...card(530), ...app])
  expect(answer.result.note).toContain('from "Tove Lind", may be a message')
  expect(answer.result.layers.join()).not.toContain("Message from")
})

const inside = <Part extends object>(parent: number, parts: readonly Part[]) =>
  parts.map((part) => ({ ...part, parent }))
const header = { ...splitScreen[0]!, parent: 0, name: "Header", role: "bar", box: boxOf([0, 0, 1170, 300]) }

it("finds the phone's bar and a message on a coloured header too", async () => {
  const banner = { ...header, parent: 1, name: "Banner", box: boxOf([20, 140, 1130, 160]) }
  const parts = [header, ...inside(1, bar), banner, ...inside(5, [drawn("Icon", [60, 180, 90, 90]), ...over.slice(1)])]
  const { named, names, isHidden } = await splitting(phone, [...parts, drawn("Photo", [60, 301, 1050, 180]), ...app])
  expect([isHidden("Status bar"), isHidden("Message from Mum"), isHidden("Header")]).toEqual([true, true, false])
  expect(names(named("Status bar").id)).toEqual(["9:07", "Signal", "Battery"])
  expect(names(named("Message from Mum").id)).toEqual(["Banner"])
})

it("takes no line of the app for the phone's bar because a time stands on it", async () => {
  const plan = [
    says("12:30", [50, 60, 120, 34]),
    says("Squats", [500, 60, 150, 34]),
    says("Finish", [990, 60, 130, 34]),
  ]
  const { answer } = await splitting(phone, [...plan, ...app])
  expect(JSON.stringify(answer.result)).not.toContain("Status bar")
})

it("names the app's own words that a message covers half", async () => {
  const half = [drawn("Photo", [60, 330, 1050, 180]), says("Tom Reed", [200, 312, 200, 34])]
  const wide = { ...over[0]!, box: boxOf([20, 140, 1130, 210]) }
  const { answer, isHidden } = await splitting(phone, [...bar, ...half, wide, ...over.slice(1), ...app, tabs])
  expect(isHidden("Message from Mum")).toBe(true)
  expect(answer.result.note).toContain('The app\'s own "Tom Reed" lay half under it')
})

it.each(["2 phút trước", "vừa xong", "1h ago", "Chat \u2022 now"])("knows a message by its time, %s", async (time) => {
  const half = drawn("Photo", [60, 290, 1050, 180])
  const parts = [over[0]!, over[1]!, says(time, [900, 190, 210, 30]), over[3]!]
  const { isHidden } = await splitting(phone, [...bar, half, ...parts, ...app, tabs])
  expect(isHidden("Message from Mum")).toBe(true)
})

it("doesn't put a sender's phone number into a layer's name", async () => {
  const half = drawn("Photo", [60, 290, 1050, 180])
  const parts = [over[0]!, says("+84 912 345 678", [200, 185, 300, 34]), over[2]!, says("Hello", [200, 235, 200, 34])]
  const { answer, isHidden } = await splitting(phone, [...bar, half, ...parts, ...app, tabs])
  expect(isHidden("Message on top")).toBe(true)
  expect(JSON.stringify(answer.result)).not.toContain("912")
})

it("names a tall message that melted into the ground behind it", async () => {
  const ground = { ...header, box: boxOf([0, 0, 1170, 560]) }
  const tall = [drawn("Icon", [70, 240, 110, 110]), ...over.slice(1), says("Bring the key", [200, 360, 300, 40])]
  const { answer } = await splitting(phone, [ground, ...inside(1, [...bar, ...tall]), ...app.slice(1)])
  expect(answer.result.note).toContain('from "Mum", may be a message')
})

it("keeps a card that the app's own button lies on", async () => {
  const button = { ...header, name: "Button", box: boxOf([450, 260, 220, 90]) }
  const parts = [...bar, ...over, button, ...inside(8, [says("Track", [500, 280, 120, 40])]), ...app, tabs]
  const { answer, isHidden } = await splitting(phone, parts)
  expect(isHidden("Mum")).toBe(false)
  expect(answer.result.note).toContain('from "Mum", may be a message')
})

it("takes the message's shadow in the round corners of the card under it out too", async () => {
  const card = { ...header, name: "Card", box: boxOf([60, 300, 1050, 400]), radius: [66, 66, 66, 66] }
  const at = bar.length + over.length + 1
  const corner = { ...drawn("Corner", [60, 296, 60, 50]), parent: at }
  const { isHidden } = await splitting(phone, [
    ...bar,
    { ...over[0]!, box: boxOf([20, 140, 1130, 190]) },
    ...over.slice(1),
    card,
    corner,
    ...app,
    tabs,
  ])
  expect([isHidden("Message from Mum"), isHidden("Message from Mum 2"), isHidden("Card")]).toEqual([true, true, false])
})
