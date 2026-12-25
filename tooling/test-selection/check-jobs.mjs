import path from "node:path"
import { browserJobs } from "./browser-change-map.mjs"
import { weightedShares } from "../timings/spec-seconds.mjs"
import { readUnitSeconds, unitTestFiles, unitTestsIn } from "./unit-test-files.mjs"

const wholeSourceJob = (job) =>
  Object.fromEntries(Object.entries(job).filter(([key]) => key !== "shard" && key !== "unitTests"))

export const unitShardBudget = 560

export const sourcePartLimit = 16

const unitShardCount = (keys, seconds) => {
  const most = Math.min(Math.max(1, keys.length), sourcePartLimit)
  for (let total = 1; total < most; total += 1) {
    const { loads, shares } = weightedShares({ keys, seconds, total })
    if (loads.every((load, index) => load <= unitShardBudget || shares[index].length === 1)) return total
  }
  return most
}

const narrowedSourceJobs = (active, unitTests, root) => {
  const firstSource = active.findIndex((job) => job.part === "source")
  if (firstSource === -1) return active
  const source = wholeSourceJob(active[firstSource])
  const total = unitShardCount(unitTestsIn(unitTests, unitTestFiles(root)), readUnitSeconds(root))
  const narrowed =
    total === 1
      ? [source]
      : [
          { ...source, unitTests: "[]" },
          ...Array.from({ length: total }, (_, index) => ({ part: "source", shard: `${index + 1}/${total}` })),
        ]
  return active.flatMap((job, index) => (job.part === "source" ? (index === firstSource ? narrowed : []) : [job]))
}

const activeJob = (parts) => (job) => {
  if (job.also === undefined) return parts[job.part] === true ? [job] : []
  const { also, ...alone } = job
  if (parts[job.part] === true) return [parts[also] === true ? job : alone]
  return parts[also] === true ? [{ ...alone, part: also }] : []
}

export const checkJobsFor = (result, jobs, root = path.resolve(import.meta.dirname, "..", "..")) => {
  const active = narrowedSourceJobs(jobs.flatMap(activeJob(result.parts)), result.unitTests, root)
  if (result.browserSpecs === "all" || result.browserSpecs.length === 0) return active
  const firstBrowser = active.findIndex((job) => job.part === "browser")
  if (firstBrowser === -1) return active
  const limit = active.filter((job) => job.part === "browser").length
  const narrowed = browserJobs(result.browserSpecs, result.browserSeconds, limit)
  return active.flatMap((job, index) => (job.part === "browser" ? (index === firstBrowser ? narrowed : []) : [job]))
}
