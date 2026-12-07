import { expect, it } from "vitest"
import { storm } from "./storm.js"

it("runs one seed the same way twice", async () => {
  const once = await storm({ source: { seed: 7 } })
  const again = await storm({ source: { seed: 7 } })
  expect(again.trace).toEqual(once.trace)
  expect(again.draws).toEqual(once.draws)
  expect(once.finding).toBeUndefined()
})

it("replays a saved list of draws exactly as the seed that drew it", async () => {
  const seeded = await storm({ source: { seed: 11 }, steps: 60 })
  const replayed = await storm({ source: { draws: seeded.draws }, steps: 60 })
  expect(replayed.trace).toEqual(seeded.trace)
})

it("sends every kept edit on seed 6829, which left ten unsent behind a held long poll before the follow loop's pause ended in a short poll", async () => {
  const outcome = await storm({ source: { seed: 6829 } })
  expect(outcome.finding).toBeUndefined()
})

it("drains the undo stack on seed 3034225331, where a reopened tab lost the deleted frame its undo put a card back into", async () => {
  const outcome = await storm({ source: { seed: 3034225331 } })
  expect(outcome.finding).toBeUndefined()
})
