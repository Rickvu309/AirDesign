import { expect, it } from "vitest"
import { heroScenes } from "./hero-scenes-art"
import { airaMood, askFor, askReady, askShown, nextTurn, settledOn, showStart, type HeroTurn } from "./hero-turns"

function play(turn: HeroTurn, seconds: number): HeroTurn {
  let now = turn
  for (let frame = 0; frame < seconds * 60; frame += 1) now = nextTurn(now, 1 / 60)
  return now
}

it("shows every campaign once and starts over", () => {
  const seen = [showStart.scene]
  let turn = showStart
  for (let frame = 0; frame < 60 * 24; frame += 1) {
    turn = nextTurn(turn, 1 / 60)
    if (turn.scene !== seen.at(-1)) seen.push(turn.scene)
  }
  expect(seen).toEqual([0, 1, 2, 3, 4, 0])
})

it("types the next ask, holds it ready, then sends it", () => {
  expect(askShown(play(showStart, 2))).toBe("")
  const typing = askShown(play(showStart, 3.6))
  expect(typing.length).toBeGreaterThan(3)
  expect(heroScenes[1]?.ask.startsWith(typing)).toBe(true)
  const ready = play(showStart, 4.4)
  expect(askShown(ready)).toBe(heroScenes[1]?.ask)
  expect(askReady(ready)).toBe(true)
  const sent = play(showStart, 4.65)
  expect(askShown(sent)).toBe("")
  expect(askReady(sent)).toBe(false)
})

it("goes to the campaign a visitor picks, then on from there", () => {
  const picked = askFor(play(showStart, 1), 3)
  expect(airaMood(play(picked, 0.5))).toBe("type")
  const shown = play(picked, 2)
  expect(shown.scene).toBe(3)
  expect(shown.before).toBe(0)
  expect(shown.next).toBe(4)
})

it("keeps the time already typed when the visitor changes their mind", () => {
  const late = play(showStart, 4)
  expect(askFor(late, 4).seconds).toBe(late.seconds)
})

it("ducks only under the falling burger", () => {
  const moods = heroScenes.map((_, scene) => airaMood({ ...settledOn(scene), seconds: 0.5 }))
  expect(moods).toEqual(["cheer", "cheer", "duck", "cheer", "cheer"])
})
