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
same("the journeys run in one job of one name", [job.strategy, job.name], [undefined, "journeys"])
same("the journey runner gets the selected names", run.env.JOURNEYS_CHANGED, "${{ inputs.journey-names }}")
same("the journey runner takes no shard", "JOURNEYS_SHARD" in run.env, false)
same("the journeys run only when changes reach them", run.if, "inputs.journeys != 'false'")
same(
  "a failed journey keeps its test results",
  job.steps.find((step) => step.if === "failure()").with.name,
  "test-results-journeys",
)
const walk = job.steps.find((step) => step.uses === "./.github/actions/self-host-walk")
same(
  "the self-host walk runs after the journeys, only when the change reaches the image, and blocks only a merge queue run",
  [walk?.if, walk?.["continue-on-error"], job.steps.indexOf(walk) > job.steps.indexOf(run)],
  ["!cancelled() && inputs.self-host == 'true'", "${{ github.event_name != 'merge_group' }}", true],
)
const told = job.steps.find((step) => (step.if ?? "").includes("steps.walk.outcome == 'failure'"))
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
