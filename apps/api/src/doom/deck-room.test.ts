import { limits } from "@airdesign/doom"
import { expect, it } from "vitest"

import { roomBytes, withRoom } from "./deck-room.js"

const turn = () => new Promise<void>((resolve) => setImmediate(resolve))

function held(bytes: number, started: number[], at: number, opened: (() => void)[]) {
  return withRoom(bytes, async () => {
    started.push(at)
    await new Promise<void>((resolve) => opened.push(resolve))
    return at
  })
}

it("holds at most its room of stored bytes at once, and the next deck's work waits its turn", async () => {
  const opened: (() => void)[] = []
  const started: number[] = []
  const most = roomBytes / limits.deckBytes
  const works = Array.from({ length: most + 2 }, (_, at) => held(limits.deckBytes, started, at, opened))
  await turn()
  expect(started).toEqual(Array.from({ length: most }, (_, at) => at))
  opened.shift()!()
  await turn()
  await turn()
  expect(started).toEqual(Array.from({ length: most + 1 }, (_, at) => at))
  while (opened.length > 0) {
    opened.shift()!()
    await turn()
    await turn()
  }
  expect(await Promise.all(works)).toEqual(Array.from({ length: most + 2 }, (_, at) => at))
  const whole = held(roomBytes, started, most + 2, opened)
  await turn()
  expect(started).toHaveLength(most + 3)
  opened.shift()!()
  await whole
})

it("lets a deck larger than the whole room in alone, and the next work waits until it is done", async () => {
  const opened: (() => void)[] = []
  const started: number[] = []
  const large = held(10 * roomBytes, started, 0, opened)
  const small = held(1, started, 1, opened)
  await turn()
  expect(started).toEqual([0])
  opened.shift()!()
  await large
  await turn()
  expect(started).toEqual([0, 1])
  opened.shift()!()
  await small
})
