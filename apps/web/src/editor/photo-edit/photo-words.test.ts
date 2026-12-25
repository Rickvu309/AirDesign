import { expect, it } from "vitest"
import { photoCopy, turnWords } from "@/copy/photo-copy"
import { chippedJobs, chipWords } from "./photo-chip"
import type { PhotoJob } from "./photo-desk"
import { editRows } from "./photo-edits"

it("a slow edit counts down in fives, then says it is almost done, then still working", () => {
  const { cutOut } = photoCopy.doing
  expect([0, 12, 38, 100].map((seconds) => chipWords("cutOut", seconds))).toEqual([
    photoCopy.about(cutOut, 40),
    photoCopy.about(cutOut, 30),
    photoCopy.almost(cutOut),
    photoCopy.still(cutOut),
  ])
  expect(chipWords("light", 50)).toBe(photoCopy.doing.light)
})

it("one chip stands on a photo, and the slow edit keeps it", () => {
  const job = (id: number, node: string, part: PhotoJob["part"]) => ({ id, node, part, started: 0 }) as PhotoJob
  const jobs = [job(1, "s:1", "light"), job(2, "s:1", "cutOut"), job(3, "s:2", "look")]
  expect(chippedJobs(jobs).map(({ id }) => id)).toEqual([2, 3])
})

it("the panel lists each edit in one order with what it did", () => {
  expect(editRows({})).toEqual([])
  const mark = { width: 0.1, points: [[0.5, 0.5]] } as const
  const rows = editRows({ straighten: -1.2, light: { auto: 40 }, erase: [mark, mark], cutOut: {} })
  expect(rows.map(({ part, detail }) => [part, detail])).toEqual([
    ["cutOut", ""],
    ["erase", photoCopy.places(2)],
    ["light", photoCopy.percent(40)],
    ["straighten", turnWords(-1.2)],
  ])
  expect(editRows({ light: "auto" })[0]?.detail).toBe(photoCopy.auto)
  expect(editRows({ light: { exposure: 20 } })[0]?.detail).toBe(photoCopy.byHand)
})
