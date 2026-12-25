import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

let failures = 0
const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures++
    console.error(`FAIL ${name}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const read = (file) => parse(fs.readFileSync(path.join(root, file), "utf8"))
const ci = read(".github/workflows/ci.yml")
const journeysFile = read(".github/workflows/journeys.yml")
const job = journeysFile.jobs.journeys
const walkJob = journeysFile.jobs.walk
const run = job.steps.find((step) => step.run === "pnpm test:journeys")

same(
  "ci passes the selected journey names",
  ci.jobs.journeys.with["journey-names"],
  "${{ needs.changes.outputs.journey-names }}",
)
same(
  "the workflow takes the selected journey names and which of its parts run",
  Object.keys(journeysFile.on.workflow_call.inputs),
  ["journey-names", "journeys", "self-host"],
)
const shards = ["1/3", "2/3", "3/3"]
same(
  "every journey runs in three shards, and named journeys run in one job",
  [job.strategy.matrix.shard, job.strategy["fail-fast"], job.name],
  [
    `\${{ fromJSON(inputs.journey-names == '' && '${JSON.stringify(shards)}' || '["1/1"]') }}`,
    false,
    "journeys${{ matrix.shard != '1/1' && format(' ({0})', matrix.shard) || '' }}",
  ],
)
same(
  "the journey runner gets the selected names and its shard",
  [run.env.JOURNEYS_CHANGED, run.env.JOURNEYS_SHARD],
  ["${{ inputs.journey-names }}", "${{ matrix.shard }}"],
)
same("the journeys run only when changes reach them", job.if, "inputs.journeys != 'false'")
same(
  "each failed shard keeps its test results under its own name",
  job.steps.find((step) => step.if === "failure()").with.name,
  "test-results-journeys-${{ strategy.job-index }}",
)
const walk = walkJob.steps.find((step) => step.uses === "./.github/actions/self-host-walk")
same(
  "the self-host walk runs beside the journeys, only when the change reaches the image, and blocks only a merge queue run",
  [walkJob.if, walkJob.needs, walk?.id, walk?.["continue-on-error"]],
  ["inputs.self-host == 'true'", undefined, "walk", "${{ github.event_name != 'merge_group' }}"],
)
const told = walkJob.steps.find((step) => (step.if ?? "").includes("steps.walk.outcome == 'failure'"))
same("a failed walk is reported by its own name", told?.run.includes("::error title=self-host walk::"), true)
same(
  "a merge queue run starts ci, and bar passes it without reading a pull request",
  [ci, read(".github/workflows/bar.yml")].map((workflow) => "merge_group" in workflow.on),
  [true, true],
)
same(
  "bar judges every pull request and nothing in the queue",
  read(".github/workflows/bar.yml").jobs.bar.steps.map((step) => step.if),
  ["github.event_name == 'merge_group'", "github.event_name != 'merge_group'", "github.event_name != 'merge_group'"],
)
const selfHost = read(".github/workflows/self-host.yml")
same("main still walks the self-host image on every push", Object.keys(selfHost.on), ["push"])
same(
  "main walks it with the same steps",
  selfHost.jobs.walk.steps.some((step) => step.uses === "./.github/actions/self-host-walk"),
  true,
)
if (failures > 0) process.exit(1)
console.log("journeys-workflow: all assertions passed")
