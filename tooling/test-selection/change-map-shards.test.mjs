import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { checkJobsFor, sourcePartLimit, unitShardBudget } from "./check-jobs.mjs"
import { same } from "../shared/same.mjs"

const timedRepo = (seconds) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "change-map-shards-"))
  for (const file of Object.keys(seconds)) {
    fs.mkdirSync(path.join(dir, path.dirname(file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), "")
  }
  fs.mkdirSync(path.join(dir, "tests"), { recursive: true })
  fs.writeFileSync(path.join(dir, "tests/unit-seconds.json"), JSON.stringify(seconds))
  execFileSync("git", ["init", "-q"], { cwd: dir })
  return dir
}

const sourceShards = [1, 2, 3].map((n) => ({
  part: "source",
  shard: `${n}/3`,
  ...(n === 1 ? { specCache: true } : {}),
}))
const scripts = { part: "scripts" }
const oauthChange = {
  parts: { source: true, scripts: false },
  unitTests: ["packages/oauth/", "apps/api/"],
  browserSpecs: [],
}
const small = timedRepo({ "packages/oauth/src/grant.test.ts": 4, "apps/api/src/grant-route.test.ts": 300 })
const large = timedRepo({
  "packages/oauth/src/grant.test.ts": 4,
  "apps/api/src/a.test.ts": unitShardBudget - 60,
  "apps/api/src/b.test.ts": unitShardBudget - 60,
})

try {
  same(
    "a unit test selection within one shard's seconds runs one source job with every step and no shard",
    checkJobsFor(oauthChange, [...sourceShards, scripts], small),
    [{ part: "source", specCache: true }],
  )
  same(
    "a unit test selection over one shard's seconds splits into timed shards beside one source job with no unit test",
    checkJobsFor(oauthChange, [...sourceShards, scripts], large),
    [
      { part: "source", specCache: true, unitTests: "[]" },
      { part: "source", shard: "1/2" },
      { part: "source", shard: "2/2" },
    ],
  )
} finally {
  fs.rmSync(small, { recursive: true, force: true })
  fs.rmSync(large, { recursive: true, force: true })
}

const recorded = Object.fromEntries(
  Array.from({ length: 16 }, (_, at) => [`apps/api/src/kept-${String(at)}.test.ts`, unitShardBudget - 10]),
)
const crowded = timedRepo(recorded)
try {
  for (let at = 0; at < 40; at += 1) fs.writeFileSync(path.join(crowded, `apps/api/src/new-${String(at)}.test.ts`), "")
  const planned = checkJobsFor(
    { parts: { source: true }, unitTests: ["apps/api/"], browserSpecs: [] },
    sourceShards,
    crowded,
  ).filter((job) => job.shard !== undefined)
  same(
    "a pull request that adds 40 unrecorded test files, each weighed at its folder's median, still plans no more source parts than the limit",
    [planned.length, planned.at(-1).shard, sourcePartLimit],
    [16, "16/16", 16],
  )
} finally {
  fs.rmSync(crowded, { recursive: true, force: true })
}
