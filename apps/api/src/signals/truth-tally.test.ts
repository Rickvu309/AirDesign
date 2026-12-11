import { expect, it } from "vitest"

import { quietly, truthTally } from "./truth-tally.js"

const flushed = (tally: ReturnType<typeof truthTally>) => {
  const sent: unknown[] = []
  const total = tally.flush((found) => sent.push(found))
  return { sent, total }
}

it("counts each truth and kind once per minute, a misnamed picture under its store, and starts again after a drain", () => {
  const tally = truthTally("r2")
  const printed = { invariant: "numbers-follow-data", kind: "printed", block: "bar" }
  tally.broken([printed, printed])
  tally.misnamed()
  expect(flushed(tally)).toEqual({
    sent: [
      { ...printed, count: 2 },
      { invariant: "picture-named", kind: "r2", block: "none", count: 1 },
    ],
    total: 3,
  })
  expect(flushed(tally)).toEqual({ sent: [], total: 0 })
})

it("sends one count per truth and kind a minute however many blocks break, named for the first, and at most eight kinds", () => {
  const tally = truthTally("folder")
  tally.broken(
    Array.from({ length: 200 }, (_, at) => ({
      invariant: "numbers-follow-data",
      kind: "printed",
      block: `b${String(at)}`,
    })),
  )
  tally.broken(
    Array.from({ length: 20 }, (_, at) => ({ invariant: "redraw-keeps-hand", kind: `k${String(at)}`, block: "bar" })),
  )
  const { sent } = flushed(tally)
  expect(sent).toHaveLength(8)
  expect(sent[0]).toEqual({ invariant: "numbers-follow-data", kind: "printed", block: "b0", count: 200 })
})

it("keeps the minute's line and the other events when a send throws, rejects or never answers, and counts one fault for the next minute", async () => {
  const unhandled: unknown[] = []
  const watching = (reason: unknown) => unhandled.push(reason)
  process.on("unhandledRejection", watching)
  const tally = truthTally("folder")
  const printed = { invariant: "numbers-follow-data", kind: "printed", block: "bar" }
  const moved = { invariant: "redraw-keeps-hand", kind: "changed", block: "bar" }
  const picture = { invariant: "picture-named", kind: "folder", block: "none" }
  tally.broken([printed, moved])
  tally.misnamed()
  const sent: unknown[] = []
  const planted = [
    () => {
      throw new Error("planted send fault")
    },
    () => Promise.reject(new Error("planted late rejection")),
    () => new Promise<void>(() => undefined),
  ]
  let at = 0
  const total = tally.flush((found) => {
    sent.push(found)
    return planted[at++]?.()
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  process.off("unhandledRejection", watching)
  expect(total).toBe(3)
  expect(sent).toHaveLength(3)
  expect(unhandled).toEqual([])
  expect(flushed(tally).sent).toEqual([
    { ...printed, kind: "fault", count: 1 },
    { ...moved, kind: "fault", count: 1 },
  ])
  expect(picture.kind).toBe("folder")
})

it("runs a check once, counts one fault when it throws or rejects, and lets one that never answers go", async () => {
  const unhandled: unknown[] = []
  const watching = (reason: unknown) => unhandled.push(reason)
  process.on("unhandledRejection", watching)
  const faults: string[] = []
  const fault = () => faults.push("fault")
  quietly(() => {
    throw new Error("planted")
  }, fault)
  quietly(() => Promise.reject(new Error("planted")), fault)
  quietly(() => new Promise<void>(() => undefined), fault)
  quietly(() => "fine", fault)
  quietly(
    () => {
      throw new Error("planted")
    },
    () => {
      throw new Error("planted again")
    },
  )
  quietly(
    () => Promise.reject(new Error("planted")),
    () => Promise.reject(new Error("planted again")),
  )
  await new Promise<void>((resolve) => setImmediate(resolve))
  process.off("unhandledRejection", watching)
  expect(faults).toEqual(["fault", "fault"])
  expect(unhandled).toEqual([])
})
