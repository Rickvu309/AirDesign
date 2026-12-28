import { expect, it } from "vitest"
import { later, type Later } from "../later.js"
import { latest } from "./latest.js"

it("asks one thing at a time, and everybody who waits gets the newest answer", async () => {
  const asked: Later<number>[] = []
  const ask = latest(async () => {
    asked.push(later<number>())
    return asked.at(-1)!.promise
  })
  const [first, second, third] = [ask(), ask(), ask()]
  expect(asked).toHaveLength(1)
  asked[0]!.resolve(1)
  expect(await first).toBe(1)
  await Promise.resolve()
  expect(asked).toHaveLength(2)
  asked[1]!.resolve(2)
  expect(await Promise.all([second, third])).toEqual([2, 2])
  const fourth = ask()
  asked[2]!.resolve(3)
  expect(await fourth).toBe(3)
})

it("goes on after an answer that failed", async () => {
  let times = 0
  const ask = latest(async () => {
    times += 1
    if (times === 1) throw new Error("lost")
    return times
  })
  const [first, second] = [ask(), ask()]
  await expect(first).rejects.toThrow("lost")
  expect(await second).toBe(2)
})
