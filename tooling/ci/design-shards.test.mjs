import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import { stepsOf } from "../check/check.mjs"
import {
  checkSteps,
  designShardCount,
  designShardVariable,
  shardOf,
  statesPerDesignShard,
} from "../check/check-steps.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

let failures = 0
const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures++
    console.error(`FAIL ${name}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const workflow = parse(fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8"))
const steps = workflow.jobs.check.steps
const stateCount = fs
  .readdirSync(path.join(root, ".agents/skills/verify-airdesign/look/states"))
  .filter((file) => file.endsWith(".mjs")).length
const designShards = designShardCount(stateCount)
const checkJobsFile = workflow.jobs.changes.steps.find((step) => step.id === "map").with["check-jobs-file"]
const designEntries = JSON.parse(fs.readFileSync(path.join(root, checkJobsFile), "utf8")).filter(
  (entry) => entry.part === "design",
)
same("a design shard is sized from the count of states", [1, 400, 401, 800, 801].map(designShardCount), [1, 1, 2, 2, 3])
same(
  `the design scans run in one check job per ${statesPerDesignShard} states, ${designShards} for ${stateCount} states`,
  designEntries.map((entry) => entry.shard),
  designShards === 1 ? [undefined] : Array.from({ length: designShards }, (_, index) => `${index + 1}/${designShards}`),
)

const browserStep = (shard) =>
  checkSteps
    .stagesFor("design", true, shard)
    .flat()
    .flatMap(stepsOf)
    .find(([name]) => name === "browser-tests")
same(
  "every design shard runs both design scans, each over its own share of the states and screens",
  designEntries.map((entry) => {
    const [, , args, env] = browserStep(entry.shard === undefined ? undefined : shardOf([`--shard=${entry.shard}`]))
    return [args, env?.[designShardVariable]]
  }),
  designEntries.map((entry) => [browserStep()[2], entry.shard]),
)

const kept = steps.find((step) => (step.with?.name ?? "").startsWith("browser-timings-"))
same(
  "each design shard keeps its design reports beside its timings, even when its browser tests fail",
  [
    kept?.if.startsWith("!cancelled() && steps.work.outputs.needed == 'true'"),
    kept?.if.includes("matrix.part == 'design'"),
    kept?.with.path,
    kept?.with.name,
  ],
  [true, true, "test-results/*.json", "browser-timings-${{ matrix.part }}-${{ strategy.job-index }}"],
)

const findings = steps.find((step) => step.run === "pnpm check --part=findings")
same(
  "the design job judges its own reports after its scans, even when a scan failed, and its judgment blocks nothing in ci",
  [
    steps.indexOf(findings) > steps.findIndex((step) => (step.run ?? "").startsWith("pnpm check --part=${{")),
    findings?.if,
    findings?.["continue-on-error"],
    findings?.id,
  ],
  [true, "!cancelled() && steps.work.outputs.needed == 'true' && matrix.part == 'design'", true, "findings"],
)
same("design-findings is a step of the design job, not a job of its own", "design-findings" in workflow.jobs, false)
if (failures > 0) process.exit(1)
console.log("design-shards: all assertions passed")
