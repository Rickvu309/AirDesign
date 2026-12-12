import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import { foldTimings, keepCiUnitSeconds } from "./timings.mjs"
import VitestMetrics, { moduleSeconds, unitSecondsResult } from "./vitest-metrics.mjs"
import LongestFirst from "./vitest-longest-first.mjs"
import { readUnitSeconds, testFilesByProject, unitSecondsFile } from "../test-selection/unit-test-files.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const files = Object.values(testFilesByProject(root)).flat().sort()
const recorded = readUnitSeconds(root)

const shardOf = async (total, index, folder = root, among = files) =>
  (
    await new LongestFirst({ config: { root: folder, shard: { index, count: total } } }).shard(
      among.map((file) => ({ moduleId: path.join(folder, file) })),
    )
  ).map((spec) => path.relative(folder, spec.moduleId))

for (const total of [1, 2, 3, 4, 6]) {
  const shares = await Promise.all(Array.from({ length: total }, (_, index) => shardOf(total, index + 1)))
  assert.deepEqual(shares.flat().toSorted(), files, `${total} shards run every unit test file exactly once`)
  assert.ok(
    shares.every((share) => share.length > 0),
    `${total} shards leave no shard empty`,
  )
  const seconds = (share) => share.reduce((sum, file) => sum + (recorded[file] ?? 0), 0)
  const loads = shares.map(seconds)
  const mean = loads.reduce((sum, load) => sum + load, 0) / total
  assert.ok(
    Math.max(...loads) <= mean * 1.05 + Math.max(...Object.values(recorded)),
    `${total} shards balance by recorded seconds: ${loads}`,
  )
}

assert.deepEqual(
  await shardOf(2, 1, root, files.toReversed()),
  await shardOf(2, 1),
  "the order the files arrive in does not change a shard",
)

const ciSteps = parse(fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8")).jobs.check.steps
const timingsSource = fs.readFileSync(path.join(root, "tooling/timings/timings.mjs"), "utf8")
const unitUpload = ciSteps.find((step) => (step.with?.name ?? "").startsWith("unit-seconds-"))
assert.deepEqual(
  [
    unitUpload?.if.includes("matrix.part == 'source'"),
    unitUpload?.with.path,
    timingsSource.includes('"unit-seconds-*"'),
  ],
  [true, unitSecondsResult, true],
  "each source shard on ci uploads its unit seconds under the name pnpm timings downloads",
)

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "unit-seconds-"))
try {
  const modules = (entries) =>
    entries.map(([file, seconds, state = "passed"]) => ({
      moduleId: path.join(folder, file),
      state: () => state,
      diagnostic: () => ({ collectDuration: seconds * 800, duration: seconds * 200 }),
      children: { allTests: () => [] },
    }))
  assert.equal(moduleSeconds(modules([["a.test.ts", 2]])[0]), 2000, "a module weighs its imports, setup and tests")
  fs.mkdirSync(path.join(folder, "tests"))
  for (const file of ["kept.test.ts", "drifted.test.ts", "added.test.ts", "failed.test.ts", "other.test.ts"])
    fs.writeFileSync(path.join(folder, file), "")
  const before = JSON.stringify({ "kept.test.ts": 10, "drifted.test.ts": 10, "gone.test.ts": 5, "failed.test.ts": 1 })
  fs.writeFileSync(path.join(folder, unitSecondsFile), before)
  fs.writeFileSync(path.join(folder, "failed.test.ts"), "large but fast")
  const sort = async (cached, projects = {}) => {
    const sequencer = new LongestFirst({
      config: { root: folder },
      cache: { getTestSpecificationResult: (spec) => cached[path.basename(spec.moduleId)] },
    })
    const tests = ["failed.test.ts", "added.test.ts", "kept.test.ts"].map((file) => ({
      moduleId: path.join(folder, file),
      project: { name: projects[file] ?? "unit", config: { sequence: { groupOrder: 0 }, isolate: true } },
    }))
    return (await sequencer.sort(tests)).map((spec) => path.basename(spec.moduleId))
  }
  assert.deepEqual(
    await sort({}),
    ["kept.test.ts", "added.test.ts", "failed.test.ts"],
    "a fresh runner starts the slow file first and estimates a new file from its folder",
  )
  assert.deepEqual(
    await sort({}, { "failed.test.ts": "api" }),
    ["kept.test.ts", "added.test.ts", "failed.test.ts"],
    "a fresh runner starts the project with the slowest file first",
  )
  assert.deepEqual(
    await sort({
      "failed.test.ts": { failed: true, duration: 1 },
      "added.test.ts": { duration: 40 },
      "kept.test.ts": { duration: 10 },
    }),
    ["failed.test.ts", "added.test.ts", "kept.test.ts"],
    "cached failures and durations keep their priority",
  )
  const shardRun = (entries) => {
    const reporter = new VitestMetrics()
    reporter.onInit({ config: { root: folder, shard: { index: 1, count: 6 } } })
    reporter.onTestRunEnd(modules(entries), [], "failed")
    return JSON.parse(fs.readFileSync(path.join(folder, unitSecondsResult), "utf8"))
  }
  const downloaded = path.join(folder, "downloaded")
  const upload = (name, measured) => {
    fs.mkdirSync(path.join(downloaded, name), { recursive: true })
    fs.writeFileSync(path.join(downloaded, name, path.basename(unitSecondsResult)), JSON.stringify(measured))
  }
  upload(
    "unit-seconds-1",
    shardRun([
      ["kept.test.ts", 12],
      ["drifted.test.ts", 25],
      ["failed.test.ts", 40, "failed"],
    ]),
  )
  upload("unit-seconds-2", shardRun([["added.test.ts", 3]]))
  assert.equal(
    fs.readFileSync(path.join(folder, unitSecondsFile), "utf8"),
    before,
    "a shard run on ci writes its passing files' seconds for upload and leaves the tracked record alone",
  )
  assert.equal(keepCiUnitSeconds(folder, downloaded), 2, "pnpm timings reads the seconds of every ci shard")
  foldTimings(folder)
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(folder, unitSecondsFile), "utf8")),
    { "added.test.ts": 3, "drifted.test.ts": 25, "failed.test.ts": 1, "kept.test.ts": 10 },
    "pnpm timings records a new file from ci, refreshes one that moved past double, and drops one that is gone",
  )
  const steady = Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`steady-${String(at)}.test.ts`, 4 + at]))
  for (const file of [...Object.keys(steady), "grown.test.ts"]) fs.writeFileSync(path.join(folder, file), "")
  fs.writeFileSync(path.join(folder, unitSecondsFile), JSON.stringify({ ...steady, "grown.test.ts": 10 }))
  fs.rmSync(downloaded, { recursive: true, force: true })
  const slowRunner = Object.entries(steady).map(([file, seconds]) => [file, seconds * 1.6])
  upload("unit-seconds-1", shardRun([...slowRunner, ["grown.test.ts", 10 * 1.6 * 1.5]]))
  keepCiUnitSeconds(folder, downloaded)
  foldTimings(folder)
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(folder, unitSecondsFile), "utf8")),
    { ...steady, "grown.test.ts": 15 },
    "pnpm timings divides a part's seconds by how much slower its runner ran, so only the file that grew is rewritten",
  )
  assert.equal(
    fs.readFileSync(path.join(folder, unitSecondsFile), "utf8").endsWith("}\n"),
    true,
    "the record ends with a newline like the browser record",
  )
} finally {
  fs.rmSync(folder, { recursive: true, force: true })
}

console.log("unit shards: every file runs in one shard, balanced by recorded seconds")
