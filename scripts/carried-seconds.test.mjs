import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import {
  carriedFile,
  carriedPlaces,
  carriedSeconds,
  carriedVariable,
  foldCarried,
  keptCarried,
  measuredSpecSeconds,
  packCarried,
  presentCarried,
  readCarried,
  unpackCarried,
} from "./carried-seconds.mjs"
import { browserShares } from "./check-steps.mjs"
import { shardSpecSeconds } from "./spec-seconds.mjs"
import { cleanEnvironment } from "./test-environment.mjs"
import { readUnitSeconds, shardUnitSeconds } from "./unit-test-files.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

assert.deepEqual(
  carriedSeconds({ "kept.test.ts": 10, "moved.test.ts": 10 }, { "moved.test.ts": 30, "new.test.ts": 4 }),
  { "kept.test.ts": 10, "moved.test.ts": 20, "new.test.ts": 4 },
  "a measured file moves halfway to its new seconds, a new file enters as measured, and an unmeasured file stays",
)

const handed = (records) => ({ [carriedVariable]: packCarried(records) })
const records = { unit: { "a.test.ts": 15 }, spec: { "home.spec.ts": 5000 } }
assert.deepEqual(unpackCarried(packCarried(records)), records, "a packed record unpacks to the same seconds")
assert.deepEqual(
  [readCarried("unit", {}), readCarried("unit", { [carriedVariable]: "" }), readCarried("spec", handed({ unit: {} }))],
  [{}, {}, {}],
  "a run that was handed nothing reads no carried seconds",
)
assert.deepEqual(shardUnitSeconds(root, {}), readUnitSeconds(root), "and its shards weigh by the tracked record")
assert.equal(shardUnitSeconds(root, handed(records))["a.test.ts"], 15, "a shard weighs a file by its carried seconds")
assert.deepEqual(
  Object.keys(readUnitSeconds(root)).filter((file) => shardUnitSeconds(root, handed(records))[file] === undefined),
  [],
  "and by the tracked record where nothing was carried",
)
assert.equal(
  shardSpecSeconds(root, handed(records))["home.spec.ts"],
  5000,
  "browser shards weigh a spec by its carried seconds",
)
assert.deepEqual(
  cleanEnvironment({ ...handed(records), PATH: "/bin" }),
  { PATH: "/bin" },
  "a test never inherits the record its job was handed, so a test that weighs files weighs them by its own",
)
const before = process.env[carriedVariable]
process.env[carriedVariable] = packCarried(records)
try {
  assert.deepEqual(
    browserShares(root, 4).shares.find((share) => share.includes("home.spec.ts")),
    ["home.spec.ts"],
    "so a spec that grew gets a shard to itself",
  )
} finally {
  if (before === undefined) delete process.env[carriedVariable]
  else process.env[carriedVariable] = before
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "carried-seconds-"))
try {
  const carried = path.join(folder, "carried")
  const downloaded = path.join(folder, "measured")
  const again = path.join(folder, "measured-again")
  const tree = path.join(folder, "tree")
  const upload = (into, name, file, report) => {
    fs.mkdirSync(path.join(into, name), { recursive: true })
    fs.writeFileSync(path.join(into, name, file), JSON.stringify(report))
  }
  const browserTest = (file, duration, status = "passed") => ({ file, duration, status, expectedStatus: "passed" })
  assert.deepEqual(keptCarried(carried), {}, "a run whose cache held nothing kept no record")

  upload(downloaded, "unit-seconds-0", "unit-seconds.json", { seconds: { "a.test.ts": 10 } })
  upload(downloaded, "unit-seconds-1", "unit-seconds.json", { seconds: { "b.test.ts": 4 } })
  fs.mkdirSync(path.join(downloaded, "unit-seconds-9"))
  fs.writeFileSync(path.join(downloaded, "unit-seconds-9", "unit-seconds.json"), '{"seconds":{"cut.test.ts":')
  upload(downloaded, "browser-timings-browser-2", "browser-timings.json", {
    status: "passed",
    tests: [browserTest("one.spec.ts", 1500), browserTest("one.spec.ts", 2500), browserTest("two.spec.ts", 700)],
  })
  upload(downloaded, "browser-timings-browser-3", "browser-timings.json", {
    status: "failed",
    tests: [browserTest("three.spec.ts", 9000), browserTest("four.spec.ts", 100, "failed")],
  })
  assert.deepEqual(
    measuredSpecSeconds(downloaded),
    { "one.spec.ts": 4, "two.spec.ts": 0.7 },
    "a spec file weighs the seconds of all its tests, and a shard that did not pass measures nothing",
  )
  assert.deepEqual(
    foldCarried(carried, downloaded, {}),
    { unit: 2, spec: 2 },
    "the fold counts what the run measured and passes over a report a stopped download cut short",
  )
  const first = keptCarried(carried)
  assert.deepEqual(
    first,
    { unit: { "a.test.ts": 10, "b.test.ts": 4 }, spec: { "one.spec.ts": 4, "two.spec.ts": 0.7 } },
    "the first run keeps what it measured",
  )
  assert.equal(fs.existsSync(path.join(carried, carriedFile)), true, "in the one file the cache holds")

  upload(again, "unit-seconds-0", "unit-seconds.json", { seconds: { "a.test.ts": 20 } })
  foldCarried(carried, again, handed(first))
  assert.deepEqual(
    keptCarried(carried),
    { unit: { "a.test.ts": 15, "b.test.ts": 4 }, spec: { "one.spec.ts": 4, "two.spec.ts": 0.7 } },
    "the next run folds its seconds halfway into what it was handed and keeps what it did not measure",
  )

  const kept = [carriedPlaces.unit(tree, "a.test.ts"), carriedPlaces.spec(tree, "one.spec.ts")]
  for (const file of kept) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, "")
  }
  assert.deepEqual(
    presentCarried(keptCarried(carried), tree),
    { unit: { "a.test.ts": 15 }, spec: { "one.spec.ts": 4 } },
    "a run hands its shards only the seconds of files the commit still has",
  )
  assert.deepEqual(presentCarried({}, tree), { unit: {}, spec: {} }, "and an empty record when it kept none")
} finally {
  fs.rmSync(folder, { recursive: true, force: true })
}

const workflow = parse(fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8"))
const place = "/home/runner/.cache/airdesign/carried-seconds"
const uses = (step, action) => (step.uses ?? "").startsWith(action)
const handedOut = "${{ needs.changes.outputs.carried }}"
const saved = "carried-seconds-${{ github.run_id }}-${{ github.run_attempt }}"

const changes = workflow.jobs.changes
const found = changes.steps.find((step) => step.id === "seconds")
const packed = changes.steps.find((step) => step.id === "carried")
const order = ["seconds", "carried", "map"].map((id) => changes.steps.findIndex((step) => step.id === id))
assert.deepEqual(
  [found.with, found["continue-on-error"], packed.run, changes.outputs.carried, order.toSorted((a, b) => a - b)],
  [
    { path: place, key: saved, "restore-keys": "carried-seconds-" },
    true,
    `node scripts/carried-seconds.mjs pack ${place}`,
    "${{ steps.carried.outputs.carried }}",
    order,
  ],
  "the changes job reads the newest carried seconds once, a failed read leaves the tracked record, and it packs them before it counts the shards",
)

const check = workflow.jobs.check
const run = check.steps.find((step) => (step.run ?? "").startsWith("pnpm check --part="))
assert.deepEqual(
  [run.env[carriedVariable], check.steps.filter((step) => JSON.stringify(step).includes("carried-seconds"))],
  [handedOut, []],
  "every shard weighs by the one record the changes job handed out, and none reads the cache itself",
)

const ci = workflow.jobs.ci
const onMain = (step) => (step.if ?? "").startsWith("github.event_name == 'push'")
const fold = ci.steps.find((step) => step.id === "fold")
const save = ci.steps.find((step) => uses(step, "actions/cache/save"))
const downloads = ci.steps.filter((step) => uses(step, "actions/download-artifact"))
const verdict = ci.steps.findIndex((step) => step.env?.RESULTS !== undefined)
const saving = [...downloads, fold, save]
assert.deepEqual(
  [
    workflow.jobs.timings,
    saving.every((step) => onMain(step) && step["continue-on-error"] === true && ci.steps.indexOf(step) > verdict),
    downloads.map((step) => [step.with.pattern, step["timeout-minutes"]]),
    fold.run,
    fold.env,
    save.with,
    save.if,
  ],
  [
    undefined,
    true,
    [
      ["unit-seconds-*", 1],
      ["browser-timings-browser-*", 1],
    ],
    `node scripts/carried-seconds.mjs fold ${place} measured`,
    { [carriedVariable]: handedOut },
    { path: place, key: saved },
    "github.event_name == 'push' && steps.fold.outcome == 'success' && steps.fold.outputs.measured != '0'",
  ],
  "on main, after its verdict, the ci job folds what the shards measured into the record and saves it for the next run; no step of it can fail the job, a stalled download stops after a minute, and a pull request gets no extra check",
)

console.log("carried-seconds: a run hands one record to its shards and saves a fresher one")
