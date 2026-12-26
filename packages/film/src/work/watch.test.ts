import { expect, it } from "vitest"
import { watchOf } from "./watch.js"

it("leaves out the time spent on other work, also when that work fails", async () => {
  let now = 100
  const watch = watchOf({ now: () => now })
  const began = watch.at()
  now += 5
  await watch.away(async () => {
    now += 1000
  })
  await expect(
    watch.away(async () => {
      now += 1000
      throw new Error("no")
    }),
  ).rejects.toThrow("no")
  now += 3
  expect(watch.at() - began).toBe(8)
})
