import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { checkJobsFor, unitShardBudget as budget, unitShardLimit as limit } from "./change-map.mjs"
import { propertyParameters } from "./property-seed.mjs"
import { weightedShares } from "./spec-seconds.mjs"

const folders = ["packages/oauth/", "packages/doom/", "apps/api/", "tests/"]
const pool = folders.flatMap((folder) =>
  Array.from({ length: 8 }, (_, index) => `${folder}${folder === "tests/" ? "" : "src/"}t${index}.test.ts`),
)
const repo = fs.mkdtempSync(path.join(os.tmpdir(), "change-map-shards-property-"))
for (const file of pool) {
  fs.mkdirSync(path.join(repo, path.dirname(file)), { recursive: true })
  fs.writeFileSync(path.join(repo, file), "")
}
execFileSync("git", ["init", "-q"], { cwd: repo })

const sourceJobs = [1, 2, 3].map((n) => ({ part: "source", shard: `${n}/3` }))
const jobsFor = (unitTests, seconds) => {
  fs.writeFileSync(path.join(repo, "tests/unit-seconds.json"), JSON.stringify(seconds))
  return checkJobsFor({ parts: { source: true }, unitTests, browserSpecs: [] }, sourceJobs, repo)
}
const shardCount = (jobs) => Math.max(1, jobs.filter((job) => job.shard !== undefined).length)
const meets = (keys, seconds, total) => {
  const { loads, shares } = weightedShares({ keys, seconds, total })
  return loads.every((load, index) => load <= budget || shares[index].length === 1)
}

const record = fc.dictionary(fc.constantFrom(...pool), fc.double({ min: 0, max: 1200, noNaN: true }), {
  maxKeys: pool.length,
})
const parameters = (test, index, numRuns) =>
  propertyParameters({ env: process.env, parameters: { numRuns }, file: fileURLToPath(import.meta.url), test, index })

try {
  fc.assert(
    fc.property(record, (seconds) => {
      const full = jobsFor("all", seconds)
      const named = jobsFor(folders, seconds)
      if (JSON.stringify(full) !== JSON.stringify(named))
        throw new Error(`a full run got ${JSON.stringify(full)}, a selection of every test ${JSON.stringify(named)}`)
    }),
    parameters("a full run gets the same source shards as a selection of every unit test", 0, 60),
  )

  fc.assert(
    fc.property(record, fc.subarray(folders, { minLength: 1 }), (seconds, selected) => {
      const keys = pool.filter((file) => selected.some((folder) => file.startsWith(folder)))
      const total = shardCount(jobsFor(selected, seconds))
      if (total > limit) throw new Error(`${total} shards are more than the ${limit} a run may start`)
      if (!meets(keys, seconds, total) && total < Math.min(limit, keys.length))
        throw new Error(`${total} shards leave one over ${budget} s with more than one file`)
      if (total > 1 && meets(keys, seconds, total - 1)) throw new Error(`${total - 1} shards would already do`)
    }),
    parameters(
      "counts the fewest source shards, up to the limit, that keep each within the budget or to one file",
      1,
      60,
    ),
  )

  fc.assert(
    fc.property(
      fc.uniqueArray(fc.string({ minLength: 1, maxLength: 4 }), { maxLength: 30 }),
      fc.dictionary(fc.string({ minLength: 1, maxLength: 4 }), fc.double({ min: 0, max: 900, noNaN: true })),
      fc.integer({ min: 1, max: 8 }),
      fc.boolean(),
      (keys, seconds, total, serial) => {
        const serialKey = serial && keys.length > 0 ? keys[0] : undefined
        const { shares, loads } = weightedShares({ keys, seconds, total, serialKey })
        const placed = shares.flat().toSorted()
        if (JSON.stringify(placed) !== JSON.stringify(keys.toSorted()))
          throw new Error(`shares ${JSON.stringify(shares)} do not hold each of ${JSON.stringify(keys)} once`)
        if (serialKey !== undefined && !shares[0].includes(serialKey))
          throw new Error(`the serial key ${serialKey} left the first share`)
        const middle = (values) => {
          const sorted = values.toSorted((a, b) => a - b)
          if (sorted.length === 0) return 1
          const half = Math.floor(sorted.length / 2)
          return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
        }
        const unrecorded = middle(Object.values(seconds))
        const weigh = (key) => (Object.hasOwn(seconds, key) ? seconds[key] : unrecorded)
        shares.forEach((share, index) => {
          const sum = share.reduce((all, key) => all + weigh(key), 0)
          if (Math.abs(sum - loads[index]) > 1e-6) throw new Error(`share ${index} loads ${loads[index]}, holds ${sum}`)
        })
      },
    ),
    parameters("splits keys into shares that hold each key once and load their seconds", 2, 300),
  )
} finally {
  fs.rmSync(repo, { recursive: true, force: true })
}
