import { expect, it } from "vitest"
import { openHeldValues } from "./held-values"

const ending = () => {
  let end = () => {}
  const ends = new Promise<void>((resolve) => {
    end = resolve
  })
  return { ends, end: () => end() }
}

it("keeps the value under the finger when an earlier edit ends", async () => {
  const values = openHeldValues<string>()
  const { ends, end } = ending()
  const settled = values.settle("a", 40, ends)
  expect(values.shown("a")).toBe(40)
  values.move("a", 70)
  end()
  await settled
  expect(values.shown("a")).toBe(70)
})

it("forgets a value that was never let go, and goes back to the one being saved", async () => {
  const values = openHeldValues<string>()
  const { ends, end } = ending()
  const settled = values.settle("a", 40, ends)
  values.move("a", 70)
  values.move("b", 10)
  values.drop("a")
  values.drop("b")
  expect([values.shown("a"), values.shown("b"), values.saving()]).toEqual([40, null, ["a"]])
  end()
  await settled
  expect([values.shown("a"), values.saving()]).toEqual([null, []])
})

it("lets the last of two saved values stand until its own edit ends", async () => {
  const values = openHeldValues<string>()
  const [one, two] = [ending(), ending()]
  const first = values.settle("a", 40, one.ends)
  const second = values.settle("a", 60, two.ends)
  one.end()
  await first
  expect(values.shown("a")).toBe(60)
  two.end()
  await second
  expect(values.shown("a")).toBeNull()
})
