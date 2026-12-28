import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm } from "./testing/open-film.js"

const start = `const shot = insert({ kind: "shot", name: "Bake", beats: 8 })
  const words = (parent, name, text, size, box, more) =>
    insert({ parent, kind: "text", name, text, size, box, ...more })
  const button = (name, box, text, more = { align: "center" }) => {
    const made = insert({ parent: shot, kind: "frame", name, radius: 30, fill: "#da792b", box })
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
    told: JSON.stringify(answer.swapped ?? []),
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
  expect(told).toContain("px wider now")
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
    `update({ target: "Go words", text: "${long}" })`,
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
     insert({ parent: made.id, kind: "shape", shape: "ellipse", name: "Mark", fill: "#ffffff", box: { x: 310, y: 40, w: 36, h: 36 } })`,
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
