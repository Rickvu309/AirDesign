import { execFile, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import { parse } from "yaml"
import { stepsOf } from "../check/check.mjs"
import { checkSteps, designScans, shardOf } from "../check/check-steps.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

let failures = 0
const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures++
    console.error(`FAIL ${name}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const workflow = parse(fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8"))
const check = workflow.jobs.check
const steps = check.steps
const text = (step) => `${step.run ?? ""} ${step.uses ?? ""} ${JSON.stringify(step.with ?? {})}`
const onlyOn = (step, part) => (step.if ?? "").includes(`matrix.part == '${part}'`)

const checkJobsFile = workflow.jobs.changes.steps.find((step) => step.id === "map").with["check-jobs-file"]
const entries = JSON.parse(fs.readFileSync(path.join(root, checkJobsFile), "utf8"))
same(
  "the check job runs the source part, the scripts part with the pdf part, and the browser tests in four shards, beside the design job; the change map counts the source shards",
  entries
    .filter((entry) => entry.part !== "design")
    .map((entry) =>
      [entry.part, entry.also ? `and ${entry.also}` : "", entry.shard ?? ""].join(" ").replace(/ +/g, " ").trim(),
    ),
  ["source", "scripts and pdf", "browser 1/4", "browser 2/4", "browser 3/4", "browser 4/4"],
)
same(
  "a job that holds two parts is named by both",
  check.name,
  "check (${{ matrix.part }}${{ matrix.also && format(' and {0}', matrix.also) || '' }}${{ matrix.shard && format(' {0}', matrix.shard) || '' }})",
)
same(
  "pnpm check gets the shard of its browser part",
  steps.find((step) => (step.run ?? "").startsWith("pnpm check --part="))?.run,
  "pnpm check --part=${{ matrix.part }}${{ matrix.shard && format(' --shard={0}', matrix.shard) || '' }}",
)
same(
  "only the unit test shards run on Arm; the browser and design jobs stay on the machines their text positions were read on",
  check["runs-on"],
  "${{ matrix.part == 'source' && matrix.shard && 'ubuntu-24.04-arm' || 'ubuntu-24.04' }}",
)
same("each shard is a job of its own name", check.name.includes("matrix.shard"), true)
same(
  "each job keeps its failed test results under a name of its own",
  steps.find((step) => step.with?.name?.startsWith("test-results-check"))?.with.name.includes("strategy.job-index"),
  true,
)
const listingWidth = 8
const listBrowserTests = async (args) =>
  (
    await promisify(execFile)(process.execPath, ["node_modules/@playwright/test/cli.js", "test", "--list", ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, CI: "" },
      maxBuffer: 64 * 2 ** 20,
    })
  ).stdout
    .split("\n")
    .filter((line) => line.includes(" › "))
    .map((line) => line.trim())
const listAll = async (argLists) => {
  const results = new Array(argLists.length)
  let next = 0
  const worker = async () => {
    while (next < argLists.length) {
      const at = next
      next += 1
      results[at] = await listBrowserTests(argLists[at])
    }
  }
  await Promise.all(Array.from({ length: Math.min(listingWidth, argLists.length) }, worker))
  return results
}
const browserStep = (part, shard) =>
  checkSteps
    .stagesFor(part, true, shard)
    .flat()
    .flatMap(stepsOf)
    .find(([name]) => name === "browser-tests")[2]
    .slice(1)
const shards = entries.filter((entry) => entry.part === "browser").map((entry) => shardOf([`--shard=${entry.shard}`]))
const [scanned, ...shardLists] = await listAll([
  browserStep("design"),
  ...shards.map((shard) => browserStep("browser", shard)),
])
const sharded = shardLists.flat()
const [everyTest] = await listAll([[]])
same(
  "the design part runs both design scans whose reports design-findings judges",
  designScans.map((file) => scanned.some((line) => line.includes(`${path.basename(file)}:`))),
  [true, true],
)
same(
  "the design part and the browser shards run every browser test exactly once",
  [...scanned, ...sharded].toSorted(),
  everyTest.toSorted(),
)
same("one failing part does not stop the others", check.strategy["fail-fast"], false)
same("ci waits for every part and journeys", workflow.jobs.ci.needs, ["check", "changes", "journeys"])
same(
  "the check jobs are the ones changes keeps",
  check.strategy.matrix.include,
  "${{ fromJSON(needs.changes.outputs.check) }}",
)

const partCheck = steps.filter((step) => (step.run ?? "").startsWith("pnpm check --part=${{"))
same("one step runs pnpm check for the job's part", partCheck.length, 1)
same(
  "the pdf part does not run pnpm check, and other parts run only when needed",
  partCheck[0].if,
  "matrix.part != 'pdf' && steps.work.outputs.needed == 'true'",
)

const work = steps.find((step) => step.id === "work")
same("every part asks whether it is needed before setup", work?.if, undefined)
same(
  "the question comes before setup",
  steps.indexOf(work) < steps.findIndex((step) => (step.uses ?? "").startsWith("pnpm/action-setup")),
  true,
)
same("the question receives the part", work?.env.PART, "${{ matrix.part }}")

const pdfCheck = steps.findIndex((step) => onlyOn(step, "pdf") && step.run === "pnpm check:pdf")
const pdfBuild = steps.findIndex((step) => onlyOn(step, "pdf") && step.run === "pnpm build:browser")
const poppler = steps.findIndex((step) => onlyOn(step, "pdf") && step.run?.includes("poppler-utils"))
same(
  "the PDF job installs Poppler and builds the app before inspecting the export",
  [poppler < pdfCheck, pdfBuild < pdfCheck, poppler >= 0, pdfBuild >= 0],
  [true, true, true, true],
)

const ciSteps = workflow.jobs.ci.steps

const rerunGuard = ciSteps[0]
const runsGuard = (attempt) =>
  spawnSync("bash", ["-e", "-c", rerunGuard.run], { encoding: "utf8", env: { ...process.env, RUN_ATTEMPT: attempt } })
same("the rerun guard reads the run attempt", rerunGuard.env, { RUN_ATTEMPT: "${{ github.run_attempt }}" })
same("a first attempt passes the rerun guard", runsGuard("1").status, 0)
same("a rerun fails the rerun guard", runsGuard("2").status, 1)
same(
  "a rerun is told to push a fix or run pnpm land again",
  runsGuard("2").stdout.includes("A failed ci run is never rerun. Push a fix, or run `pnpm land` again"),
  true,
)
same("a later rerun fails the rerun guard too", runsGuard("10").status, 1)
same("the rerun guard runs on every event and before every other ci step", workflow.jobs.ci.if, "${{ always() }}")
same("the verdict is the second ci step, after the rerun guard", ciSteps[1].env?.RESULTS, "${{ toJSON(needs) }}")
same(
  "only a failure on main opens the main is red issue",
  steps.filter((step) => (step.run ?? "").includes("red-main.sh")).map((step) => step.if),
  ["failure() && github.event_name == 'push'"],
)

const journeys = workflow.jobs.journeys
same(
  "journeys run on pull requests, unless changes said nothing they walk changed and the self-host image did not change",
  journeys.if,
  "${{ !cancelled() && github.event_name != 'push' && (needs.changes.outputs.journeys != 'false' || needs.changes.outputs.self-host == 'true') }}",
)
same(
  "ci tells the journeys job which of its parts run",
  [journeys.with.journeys, journeys.with["self-host"]],
  ["${{ needs.changes.outputs.journeys }}", "${{ needs.changes.outputs.self-host }}"],
)
same("ci calls the reusable journeys workflow", journeys.uses, "./.github/workflows/journeys.yml")
const journeysFile = parse(fs.readFileSync(path.join(root, ".github/workflows/journeys.yml"), "utf8"))
same("the journeys workflow can be called from ci", "workflow_call" in journeysFile.on, true)
same("journeys no longer run on push", "push" in journeysFile.on, false)
same("journeys keep manual dispatch", "workflow_dispatch" in journeysFile.on, true)
same(
  "journeys no longer open or close main issues",
  journeysFile.jobs.journeys.steps.some((step) => /red-main|gh issue/.test(step.run ?? "")),
  false,
)

const execute = (run, env) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "airdesign-ci-work-"))
  try {
    const output = path.join(folder, "output")
    const result = spawnSync("bash", ["-e", "-c", run], {
      encoding: "utf8",
      env: {
        ...process.env,
        GITHUB_OUTPUT: output,
        GITHUB_EVENT_NAME: "push",
        ...env,
      },
    })
    return { status: result.status, output: fs.existsSync(output) ? fs.readFileSync(output, "utf8").trim() : "" }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
}
const restore = steps.find((step) => step.id === "work-cache")
const save = steps.find(
  (step) => (step.uses ?? "").startsWith("actions/cache/save") && step.with.path === restore?.with.path,
)
same("check restores and saves the same performance cache", restore?.with.key, save?.with.key)
same(
  "check gates expensive setup and work",
  steps
    .filter((step) => /pnpm|postgres|actions\/tla|actions\/setup-node/.test(text(step)) && step.id !== "work-cache")
    .every((step) => step.if?.includes("steps.work.outputs.needed == 'true'")),
  true,
)
for (const event of ["pull_request", "merge_group", "push"]) {
  for (const part of ["source", "scripts", "design", "browser", "pdf"]) {
    for (const shard of ["", "1/4"]) {
      const needed = part !== "design" || event === "pull_request"
      const mutation = part === "source" && shard === "" && event === "pull_request"
      same(
        `${event} ${part} ${shard} needed=${needed} mutation=${mutation}`,
        execute(work.run, { GITHUB_EVENT_NAME: event, PART: part, SHARD: shard }),
        { status: 0, output: `needed=${needed}\nmutation=${mutation}` },
      )
    }
  }
}
const named = (name) => steps.find((step) => step.name === name)
same(
  "mutation runs in the source job without a shard, after its checks, and blocks nothing in ci",
  ["Report planted faults on changed code", "Report new tests that pass without their change"].map((name) => [
    named(name)?.if,
    named(name)?.["continue-on-error"],
    steps.indexOf(named(name)) > steps.indexOf(partCheck[0]),
  ]),
  [
    ["!cancelled() && steps.work.outputs.mutation == 'true'", true, true],
    ["!cancelled() && steps.work.outputs.mutation == 'true'", true, true],
  ],
)
same(
  "the pdf steps run even when the scripts part beside them failed",
  steps.filter((step) => onlyOn(step, "pdf")).every((step) => step.if.startsWith("!cancelled() && ")),
  true,
)
const report = named("Report each part")
same(
  "each job names every part it ran and how it ended, after them all, whatever failed",
  [
    report?.if,
    report?.run,
    steps.indexOf(report) > steps.indexOf(named("Report new tests that pass without their change")),
  ],
  ["!cancelled() && steps.work.outputs.needed == 'true'", "node tooling/ci/part-report.mjs", true],
)
same(
  "every pdf step respects the shared decision",
  steps.filter((step) => onlyOn(step, "pdf")).every((step) => step.if.includes("steps.work.outputs.needed == 'true'")),
  true,
)
const depthFor = (part) =>
  new Function(
    `return ${steps[0].with["fetch-depth"]
      .replace(/^\$\{\{|\}\}$/g, "")
      .replaceAll("matrix.part", JSON.stringify(part))
      .replaceAll("!=", "!==")
      .replaceAll("==", "===")
      .replaceAll("!===", "!==")}`,
  )()
same(
  "the source and scripts parts read the whole history for commit-authors, linear-branch and timings; the others take one commit",
  ["source", "scripts", "browser", "design", "pdf"].map(depthFor),
  [0, 0, 1, 1, 1],
)
if (failures > 0) process.exit(1)
console.log("ci-parts: all assertions passed")
