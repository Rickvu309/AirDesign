import { expect, test } from "vitest"
import { daydreamChristmasDreams } from "@/copy/daydream-christmas-copy"
import { dreams, nextDream } from "./dreams"

const heads = (pick: number) => dreams[pick]?.slides.map(({ head }) => head)
const christmas = daydreamChristmasDreams.map(({ slides }) => slides.map(({ head }) => head))

test("in season a Christmas daydream comes first, and every other one still gets its turn", () => {
  let pick = nextDream(undefined, true, () => 0)
  expect(heads(pick)).toEqual(christmas[0])
  const seen = new Set([pick])
  for (let turn = 1; turn < dreams.length; turn++) seen.add((pick = nextDream(pick, true, () => 0)))
  expect(seen.size).toBe(dreams.length)
})

test("out of season no Christmas daydream shows, even after one just did", () => {
  let pick = nextDream(undefined, false, () => 0.999)
  for (let turn = 0; turn < dreams.length * 2; turn++) {
    expect(christmas).not.toContainEqual(heads(pick))
    pick = nextDream(pick, false, () => 0)
  }
  expect(christmas).not.toContainEqual(heads(nextDream(dreams.length - 1, false, () => 0)))
})
