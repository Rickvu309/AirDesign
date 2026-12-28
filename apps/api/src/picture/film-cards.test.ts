import { expect, it } from "vitest"

import { FilmCards } from "./film-cards.js"
import type { Halt, Made } from "./picture-wire.js"

const drawn = { card: Buffer.from("a picture").toString("base64") }

it("tries again soon after a passing fault, late after a film too heavy to draw, and at once when it was busy", async () => {
  let now = 0
  const cards = new FilmCards(() => now)
  let draws = 0
  const card = (key: string, says: Made | Halt) =>
    cards.card(key, () => {
      draws += 1
      return Promise.resolve(says)
    })
  for (const [key, fault, seconds] of [
    ["lost", "lost", 5],
    ["missing", { failure: "missing" }, 60],
    ["heavy", { heavy: "it took too long" }, 600],
  ] as const) {
    draws = 0
    expect(await card(key, fault)).toBeUndefined()
    expect(cards.failed(key)).toBe(true)
    now += seconds * 1000 - 1
    expect(await card(key, drawn)).toBeUndefined()
    now += 1
    expect(cards.failed(key)).toBe(false)
    expect(await card(key, drawn)).toEqual(Buffer.from("a picture"))
    expect(draws).toBe(2)
  }
  expect(await card("busy", "busy")).toBe("busy")
  expect(cards.failed("busy")).toBe(false)
  expect(await card("busy", drawn)).toEqual(Buffer.from("a picture"))
})

it("takes a painter that throws as a passing fault, and lets go of the card asked for longest ago", async () => {
  const cards = new FilmCards()
  expect(await cards.card("throws", () => Promise.reject(new Error("no")))).toBeUndefined()
  let draws = 0
  const draw = () => {
    draws += 1
    return Promise.resolve(drawn)
  }
  for (let at = 0; at < 64; at += 1) await cards.card(`film ${String(at)}`, draw)
  await cards.card("film 0", draw)
  await cards.card("one more", draw)
  expect(draws).toBe(65)
  await cards.card("film 0", draw)
  expect(draws).toBe(65)
  await cards.card("film 1", draw)
  expect(draws).toBe(66)
})
