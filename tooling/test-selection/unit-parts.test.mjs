import path from "node:path"
import { fileURLToPath } from "node:url"
import { stepsOf } from "../check/check.mjs"
import { checkSteps, everyChange } from "../check/check-steps.mjs"
import { weightedShares } from "../timings/spec-seconds.mjs"
import { sourcePartLimit } from "./check-jobs.mjs"
import { readUnitSeconds, unitTestFiles, unitTestsIn } from "./unit-test-files.mjs"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const inventory = unitTestFiles(root)
const seconds = readUnitSeconds(root)

const partFiles = (changes, current, total) => {
  const step = checkSteps
    .stagesFor("source", true, { current, total }, changes)
    .flat()
    .flatMap(stepsOf)
    .find(([name]) => name === "unit-tests")
  return step === undefined ? [] : step[2].slice(2)
}

const partCounts = Array.from({ length: sourcePartLimit - 2 }, (_, at) => at + 3)
const coverage = (changes, reached) =>
  partCounts.map((total) => {
    const parts = Array.from({ length: total }, (_, at) => partFiles(changes, at + 1, total))
    const all = parts.flat()
    return {
      total,
      once: new Set(all).size === all.length,
      every: JSON.stringify(all.toSorted()) === JSON.stringify(reached.toSorted()),
      flags: parts.some((files) => files.some((file) => file.startsWith("-"))),
    }
  })
const expected = partCounts.map((total) => ({ total, once: true, every: true, flags: false }))

same(
  "every part runs its own unit test files by name and no Vitest shard, and the parts together run each file exactly once, for 3 to 16 parts",
  coverage(everyChange, inventory),
  expected,
)
const folders = ["packages/taste/", "apps/api/", "tests/"]
same(
  "a pull request's selection splits the same way: each selected file once, nothing outside it",
  coverage({ ...everyChange, unitTests: folders }, unitTestsIn(folders, inventory)),
  expected,
)
same(
  "a file filter names exactly one file: no unit test path is part of another's",
  inventory.filter((file) => inventory.some((other) => other !== file && other.includes(file))),
  [],
)
same(
  "the parts are filled by recorded seconds, longest first, so each part's estimate is within 15% of the mean",
  partCounts.map((total) => {
    const { loads } = weightedShares({ keys: inventory, seconds, total })
    const mean = loads.reduce((sum, load) => sum + load, 0) / total
    return Math.max(...loads) <= mean * 1.15
  }),
  partCounts.map(() => true),
)
same(
  "a file with no recorded time weighs the median of the recorded ones",
  weightedShares({ keys: ["a", "b", "c", "new"], seconds: { a: 1, b: 9, c: 3 }, total: 2 }).loads,
  [9, 7],
)
