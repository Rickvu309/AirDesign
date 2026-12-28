import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm } from "./testing/open-film.js"

const start = `const shot = insert({ kind: "shot", name: "Bake", beats: 8 })
  const words = (parent, name, text, size, box, more) =>
    insert({ parent, kind: "text", name, text, size, box, ...more })
  const button = (name, box, text, more = { align: "center" }) => {
    const made = insert({ parent: shot, kind: "frame", name, radius: 30, fill: "accent1", box })
    words(made, name + " words", text, 46, { x: 0, y: 30, w: box.w, h: 60 }, more)
  }
`

async function pressed(script: string, change: string) {
  const film = await openFilm()
  await film.landed(`${start}${script}`)
  const was = film.fold()
  const answer = await film.landed(change)
  const boxIn = (view: doom.Doom, name: string) => {
    const node = [...view.nodes.values()].find((each) => doom.propOf(each, "name") === name)!
    return doom.propOf(node, "box")!
  }
  const measure = doom.measureWith({})
  const wordsIn = (name: string) => {
    const view = film.fold()
    const node = [...view.nodes.values()].find((each) => doom.propOf(each, "name") === name)!
    const text = doom.propOf(node, "text")!
    return { wide: measure(text, doom.deckOf(view).theme, null).w, size: text.spans[0]?.size }
  }
  return {
    before: (name: string) => boxIn(was, name),
    after: (name: string) => boxIn(film.fold(), name),
    wordsIn,
    told: answer.note,
  }
}

const long = "Jetzt den ganzen Ofen starten"

it("keeps the space around longer words, and grows a button away from the edge it stands at", async () => {
  const { before, after, wordsIn, told } = await pressed(
    `button("Go", { x: 1440, y: 80, w: 370, h: 118 }, "Start baking")`,
    `update({ target: "Go words", text: "${long}" })`,
  )
  const [was, now] = [before("Go"), after("Go")]
  expect(now.x + now.w).toBeCloseTo(was.x + was.w)
  expect(now.w).toBeGreaterThan(was.w)
  const { wide, size } = wordsIn("Go words")
  expect(size).toBe(46)
  expect((now.w - wide) / 2).toBeGreaterThan(20)
  expect(told).toContain("px wider now, around its new words.")
})

it("grows both ways in the middle, and to the right at the left edge", async () => {
  const middle = await pressed(
    `button("Go", { x: 775, y: 80, w: 370, h: 118 }, "Start baking")`,
    `update({ target: "Go words", text: "${long}" })`,
  )
  expect(Math.abs(middle.after("Go").x + middle.after("Go").w / 2 - 960)).toBeLessThanOrEqual(1)
  const left = await pressed(
    `button("Go", { x: 110, y: 80, w: 370, h: 118 }, "Start baking")`,
    `update({ target: "Go words", text: "${long}" })`,
  )
  expect(left.after("Go").x).toBe(110)
  expect(left.after("Go").w).toBeGreaterThan(370)
})

it("sets the words smaller where another layer leaves no room, and never too small to read", async () => {
  const { after, wordsIn, told } = await pressed(
    `button("Go", { x: 110, y: 80, w: 370, h: 118 }, "Start baking")
     button("Stop", { x: 500, y: 80, w: 370, h: 118 }, "Stop")`,
    `update({ target: "Go words", text: "Start the baking" })`,
  )
  expect(after("Go").w).toBeLessThanOrEqual(370)
  expect(wordsIn("Go words").size).toBeLessThan(46)
  expect(wordsIn("Go words").size).toBeGreaterThanOrEqual(32)
  expect(told).toContain("instead of 46")
})

it("moves the mark behind the words along", async () => {
  const { before, after } = await pressed(
    `button("Go", { x: 110, y: 80, w: 370, h: 118 }, "Start", { align: "left" })
     const [made] = get({ target: shot }).nodes.filter(({ name }) => name === "Go")
     insert({ parent: made.id, kind: "shape", shape: "ellipse", name: "Mark", fill: "accent1", box: { x: 310, y: 40, w: 36, h: 36 } })`,
    `update({ target: "Go words", text: "${long}" })`,
  )
  expect(after("Mark").x - before("Mark").x).toBeCloseTo(after("Go").w - before("Go").w)
  expect(after("Mark").x).toBeGreaterThan(before("Mark").x)
})

it("leaves a button alone that has the room, holds more than one text or opens by a move", async () => {
  for (const [script, change] of [
    [`button("Go", { x: 110, y: 80, w: 1400, h: 118 }, "Start")`, `update({ target: "Go words", text: "${long}" })`],
    [
      `button("Go", { x: 110, y: 80, w: 370, h: 118 }, "Start baking")
       const [made] = get({ target: shot }).nodes.filter(({ name }) => name === "Go")
       words(made.id, "Time", "4 am", 20, { x: 10, y: 90, w: 80, h: 24 })`,
      `update({ target: "Go words", text: "${long}" })`,
    ],
    [
      `button("Go", { x: 110, y: 80, w: 370, h: 118 }, "Start baking")
       animate({ target: "Go", at: 1, to: { w: 900 } })`,
      `update({ target: "Go words", text: "${long}" })`,
    ],
    [`button("Go", { x: 110, y: 80, w: 370, h: 118 }, "Start baking")`, `update({ target: "Go words", text: "Go" })`],
  ] as const) {
    const { before, after, told } = await pressed(script, change)
    expect(doom.sameValue(after("Go"), before("Go")), script).toBe(true)
    expect(told).not.toContain("wider")
  }
})

const rows = `insert({ parent: shot, kind: "frame", name: "Row", fill: "accent1", box: { x: 110, y: 230, w: 1700, h: 120 } })`
const headline = `words(shot, "Head", "Your orders today", 96, { x: 110, y: 80, w: 1100, h: 130 })`

it("widens a headline before it would run under the rows below, then sets it smaller, and says when neither helps", async () => {
  const free = await pressed(`${headline}\n${rows}`, `update({ target: "Head", text: "All the orders of today" })`)
  expect(free.after("Head").w).toBeGreaterThan(1100)
  expect(free.wordsIn("Head").size).toBe(96)
  const beside = `button("Go", { x: 1240, y: 80, w: 570, h: 118 }, "Start")`
  const tight = await pressed(
    `${headline}\n${rows}\n${beside}`,
    `update({ target: "Head", text: "All the orders of today" })`,
  )
  expect(tight.wordsIn("Head").size).toBeLessThan(96)
  expect(tight.wordsIn("Head").wide).toBeLessThanOrEqual(tight.after("Head").w + 1)
  const lost = await pressed(
    `${headline}\n${rows}\n${beside}`,
    `update({ target: "Head", text: "All the orders of today and for the whole of the week" })`,
  )
  expect(lost.wordsIn("Head").size).toBe(96)
  expect(lost.told).toContain("Say it in fewer words")
})

it("lets a headline take a second line where nothing lies below", async () => {
  const { after, before, wordsIn } = await pressed(
    headline,
    `update({ target: "Head", text: "All the orders of today" })`,
  )
  expect(after("Head").w).toBe(before("Head").w)
  expect(wordsIn("Head").size).toBe(96)
})

it("leaves cards, words that stand aside and a place given in the same change as they are", async () => {
  const low = `insert({ parent: shot, kind: "frame", name: "Go", box: { x: 110, y: 80, w: 1200, h: 118 } })`
  for (const [script, change] of [
    [
      `button("Go", { x: 110, y: 200, w: 500, h: 600 }, "Fresh bread")`,
      `update({ target: "Go words", text: "Fresh bread every morning" })`,
    ],
    [
      `const go = ${low}
       words(go, "Go words", "Fresh bread", 46, { x: 60, y: 30, w: 300, h: 60 }, { align: "center" })`,
      `update({ target: "Go words", text: "Fresh bread today" })`,
    ],
    [
      `button("Go", { x: 775, y: 80, w: 370, h: 118 }, "Start baking")`,
      `update({ target: "Go words", text: "${long}", size: 40, box: { x: 10, w: 350 } })`,
    ],
  ] as const) {
    const { before, after, wordsIn } = await pressed(script, change)
    expect(doom.sameValue(after("Go"), before("Go")), script).toBe(true)
    expect(wordsIn("Go words").size, script).toBe(change.includes("size") ? 40 : 46)
    if (change.includes("box")) expect(after("Go words")).toMatchObject({ x: 10, w: 350 })
    else expect(after("Go words").x).toBe(before("Go words").x)
  }
})

it("changes nothing when the words can't fit, and when another format has its own button", async () => {
  const full = await pressed(
    `button("Go", { x: 775, y: 80, w: 370, h: 118 }, "Start baking")
     button("One", { x: 390, y: 80, w: 370, h: 118 }, "One")
     button("Two", { x: 1160, y: 80, w: 370, h: 118 }, "Two")`,
    `update({ target: "Go words", text: "${long} und danach alles andere" })`,
  )
  expect(full.after("Go words")).toEqual(full.before("Go words"))
  expect(full.wordsIn("Go words").size).toBe(46)
  expect(full.told).toContain("Say it in fewer words")

  const film = await openFilm()
  await film.landed(`${start}button("Go", { x: 775, y: 80, w: 370, h: 118 }, "Start baking")`)
  await film.landed(`format({ to: "9:16" })
    update({ target: "Go", box: { x: 400, y: 900, w: 300, h: 90 } })`)
  const { note } = await film.landed(`update({ target: "Go words", text: "${long}" })`)
  const go = [...film.fold().nodes.values()].find((node) => doom.propOf(node, "name") === "Go")
  expect(doom.propOf(go, "box")).toMatchObject({ x: 775, w: 370 })
  expect(note).toContain("Make room for the words in each format")
})
