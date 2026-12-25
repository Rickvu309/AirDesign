import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fixtureGit } from "../shared/fixture-git.mjs"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import { changeMap, ciParts, githubOutput, readChangeGraph } from "./change-map.mjs"
import { sourcePartLimit } from "./check-jobs.mjs"
import { weightedShares } from "../timings/spec-seconds.mjs"
import { readUnitSeconds, unitTestsIn } from "./unit-test-files.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const same = (name, actual, expected) => assert.deepEqual(actual, expected, name)
const workflow = parse(fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8"))
const action = parse(fs.readFileSync(path.join(root, ".github/actions/ci-changes/action.yml"), "utf8"))
const changes = workflow.jobs.changes
const mapStep = changes.steps.find((step) => step.id === "map")
const checkJobsFile = mapStep.with["check-jobs-file"]
const checkJobs = JSON.parse(fs.readFileSync(path.join(root, checkJobsFile), "utf8"))

const git = (folder, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    cwd: folder,
    encoding: "utf8",
    env: fixtureGit(),
  }).trim()

const repo = fs.mkdtempSync(path.join(os.tmpdir(), "airdesign-ci-changes-"))
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
  .split("\0")
  .filter((file) => file && fs.existsSync(path.join(root, file)))
for (const file of tracked) {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  if (path.basename(file).startsWith(".git") || file === "tooling/test-selection/change-map.mjs")
    fs.copyFileSync(path.join(root, file), path.join(repo, file))
  else fs.symlinkSync(path.join(root, file), path.join(repo, file))
}
git(repo, "init", "-q", "-b", "main")
git(repo, "add", "-A")
git(repo, "commit", "-q", "-m", "base")
const start = git(repo, "rev-parse", "HEAD")

const touch = (files, edit = (before) => `${before}\n`) => {
  for (const file of files) {
    const at = path.join(repo, file)
    const before = fs.existsSync(at) ? fs.readFileSync(at, "utf8") : ""
    fs.rmSync(at, { force: true })
    fs.mkdirSync(path.dirname(at), { recursive: true })
    fs.writeFileSync(at, edit(before))
  }
  git(repo, "add", "-A")
  git(repo, "commit", "-q", "--allow-empty", "-m", "change")
}

const outputOf = (lines) =>
  Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]))

const pushed = "c".repeat(40)
const queueRun = { id: 7, event: "merge_group", head_sha: pushed, conclusion: "success", run_attempt: 1 }

const step = (event, actionName = "opened", queueRuns = []) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "airdesign-ci-changes-run-"))
  try {
    fs.writeFileSync(path.join(temp, "runs.json"), JSON.stringify({ workflow_runs: queueRuns }))
    fs.writeFileSync(
      path.join(temp, "gh"),
      queueRuns === "unreachable"
        ? "#!/bin/sh\nexit 1\n"
        : `#!/bin/sh\nfor last; do :; done\nexec jq -r "$last" "${temp}/runs.json"\n`,
      { mode: 0o755 },
    )
    const output = path.join(temp, "output")
    const result = spawnSync("bash", ["-c", action.runs.steps[0].run], {
      cwd: repo,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${temp}:${process.env.PATH}`,
        GITHUB_REPOSITORY: "a/b",
        GITHUB_SHA: pushed,
        EVENT_NAME: event,
        EVENT_ACTION: actionName,
        CHECK_JOBS_FILE: checkJobsFile,
        GITHUB_OUTPUT: output,
        RUNNER_TEMP: temp,
      },
    })
    assert.equal(result.status, 0, result.stderr)
    return outputOf(fs.readFileSync(output, "utf8").trim().split("\n"))
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

const pullRequestStep = (files) => {
  git(repo, "checkout", "-q", "--detach", start)
  touch(files)
  return step("pull_request")
}

let reusedPush
let graph
const pullRequest = (files) => {
  graph ??= readChangeGraph(repo)
  return outputOf(githubOutput(changeMap([...files].sort(), graph), checkJobs, repo))
}

const partsOn = (said) => ciParts.filter((part) => said[part] === "true")
const jobName = (job) => [job.part, job.also ? `and ${job.also}` : "", job.shard ?? ""].filter(Boolean).join(" ")
const jobsOf = (said) => JSON.parse(said.check).map(jobName)
const withoutSourceShards = (jobs) => jobs.filter((job) => !/^source \d/.test(job))
const everyJob = withoutSourceShards(checkJobs.map(jobName))
const unitShardBound = 900
const shardsFit = (loads) => loads.length === sourcePartLimit || loads.every((load) => load <= unitShardBound)
const sourceShardsFit = (said, name) => {
  const selected = unitTestsIn(said["unit-tests"] === "all" ? "all" : JSON.parse(said["unit-tests"]))
  const shards = JSON.parse(said.check).filter((job) => job.part === "source" && job.shard !== undefined)
  const { loads } = weightedShares({ keys: selected, seconds: readUnitSeconds(root), total: shards.length })
  assert.ok(
    shards.length > 1 && shardsFit(loads),
    `${name}: every source shard fits in ${unitShardBound} estimated seconds, or there are already ${sourcePartLimit}: ${loads}`,
  )
}
const everyPartAndJob = (said, name) => {
  sourceShardsFit(said, name)
  return [partsOn(said), withoutSourceShards(jobsOf(said))]
}

try {
  const docs = pullRequestStep(["COMMANDS.md"])
  same("the step and the map agree on a glossary row", pullRequest(["COMMANDS.md"]), docs)
  same(
    "895aee5b4, a glossary row, runs only source and scripts, with no unit test folder and no model check",
    [partsOn(docs), jobsOf(docs), docs["unit-tests"], docs["model-check"]],
    [["source", "scripts"], ["source", "scripts"], "[]", "false"],
  )
  const reopened = step("pull_request", "reopened")
  same(
    "reopening that docs pull request runs every part so the fresh run can test the original failure",
    everyPartAndJob(reopened, "reopened"),
    [ciParts, everyJob],
  )

  const taste = pullRequest(["packages/taste/src/index.ts"])
  const selected = unitTestsIn(JSON.parse(taste["unit-tests"]))
  const source = JSON.parse(taste.check).filter((job) => job.part === "source")
  const shards = source.length - 1
  const seconds = readUnitSeconds(root)
  assert.ok(weightedShares({ keys: selected, seconds, total: 1 }).loads[0] > unitShardBound)
  assert.ok(shards > 1, "a taste-wide pull request splits the selected unit tests into source shards")
  same("the source job runs the other source checks once", source[0], {
    part: "source",
    specCache: true,
    unitTests: "[]",
  })
  same(
    "each source shard inherits the change map's unit selection",
    source.slice(1),
    Array.from({ length: shards }, (_, index) => ({ part: "source", shard: `${index + 1}/${shards}` })),
  )
  const { loads } = weightedShares({ keys: selected, seconds, total: shards })
  assert.ok(
    shardsFit(loads),
    `every source shard fits in ${unitShardBound} estimated seconds, or there are already ${sourcePartLimit}: ${loads}`,
  )

  const agent = pullRequest(["packages/agent/src/index.ts"])
  assert.ok(
    JSON.parse(agent.check).filter((job) => job.shard !== undefined && job.part === "source").length < sourcePartLimit,
    "an agent package change needs fewer source shards than the limit, so its shards are held to the bound",
  )
  sourceShardsFit(agent, "an agent package change")

  same("a taste source file runs House and one old style", taste.styles, "")
  for (const file of [
    "packages/taste/files/procedures/choose-style/styles/midnight.json",
    "packages/taste/files/procedures/choose-style/styles/technical.json",
    "packages/taste/src/variables/styles.ts",
    "packages/taste/files/variables/by-part/region.json",
    "packages/doom/src/model/theme.ts",
    "packages/taste/src/restyled-blocks.ts",
    "packages/taste/src/saved-decks/saved-decks.ts",
    "packages/agent/src/operations/variables.ts",
  ])
    same(
      `${file} runs every style on its pull request, as 2800 needed for its region strokes`,
      pullRequest([file]).styles,
      "all",
    )

  const small = pullRequest(["packages/oauth/src/index.test.ts"])
  same(
    "a small selection runs its unit tests in one source job",
    [JSON.parse(small.check).filter((job) => job.part === "source"), JSON.parse(small["unit-tests"])],
    [[{ part: "source", specCache: true }], ["packages/oauth/"]],
  )

  const spec = pullRequest(["tests/browser/editor-presenting.spec.ts"])
  same(
    "69807ec35, one browser spec, runs one browser job and skips the PDF check",
    [partsOn(spec), jobsOf(spec), JSON.parse(spec.check).at(-1).browserSpecs, spec["unit-tests"]],
    [["source", "browser"], ["source", "browser"], ["tests/browser/editor-presenting.spec.ts"], "[]"],
  )

  const pdf = pullRequest(["tests/browser/export-pdf.spec.ts"])
  same(
    "a PDF export spec change runs browser tests and checks the exported file",
    [pdf.browser, pdf.pdf],
    ["true", "true"],
  )

  const fixture = pullRequest(["tests/browser/font-widths.ts"])
  same(
    "a browser helper runs its importing specs and skips the other browser and PDF work",
    [partsOn(fixture), jobsOf(fixture), JSON.parse(fixture.check).at(-1).browserSpecs],
    [["source", "browser"], ["source", "browser"], ["tests/browser/font-widths.spec.ts"]],
  )

  for (const file of ["launch.ts", "deck-test.ts", "api-stack.ts", "font-preview.mjs", "preview-server.mjs"]) {
    const shared = pullRequest([`tests/browser/${file}`])
    same(
      `${file} runs the full browser matrix`,
      jobsOf(shared).filter((job) => job.startsWith("browser")),
      ["browser 1/4", "browser 2/4", "browser 3/4", "browser 4/4"],
    )
    same(`${file} also reaches PDF`, shared.pdf, "true")
  }

  const catalog = pullRequest(["packages/catalog/src/trait-wire-transition.ts"])
  same(
    "384e45760, a catalog source file, runs its importers' unit tests and the parts the app, api and site feed, and PDF",
    [partsOn(catalog), JSON.parse(catalog["unit-tests"])],
    [
      ["source", "scripts", "design", "browser", "journeys", "pdf"],
      [
        ".agents/skills/",
        "apps/api/",
        "apps/site/",
        "apps/web/",
        "packages/agent/",
        "packages/catalog/",
        "packages/live/",
        "packages/mcp/",
        "tests/",
        "tooling/trial/",
      ],
    ],
  )

  const ci = pullRequest([
    ".github/workflows/ci.yml",
    "scripts/check-mutation.mjs",
    "scripts/check-mutation.rule.md",
    "scripts/check-mutation.test.mjs",
    "scripts/ci-crashes.test.mjs",
  ])
  same(
    "e9fddbc20, a CI change, runs every part, every check job and every unit test",
    [...everyPartAndJob(ci, "a CI change"), ci["unit-tests"]],
    [ciParts, everyJob, "all"],
  )

  git(repo, "checkout", "-q", "--detach", start)
  touch(["COMMANDS.md"])
  const pr = git(repo, "rev-parse", "HEAD")
  git(repo, "checkout", "-q", "--detach", start)
  touch(["tests/browser/export-pdf.spec.ts"])
  git(repo, "merge", "-q", "--no-ff", "-m", "merge", pr)
  same(
    "on GitHub's merge commit the base is the first parent, so a PDF spec change on main alone does not run the PDF job",
    partsOn(step("pull_request")).includes("pdf"),
    false,
  )

  git(repo, "checkout", "-q", "--detach", start)
  touch(["COMMANDS.md"])
  for (const event of ["merge_group", "push"])
    same(
      `a ${event} run passes --full and runs every part and job, with source shards counted like a selection's`,
      everyPartAndJob(step(event), event),
      [ciParts, everyJob],
    )
  same("a push run on main sweeps every style", step("push").styles, "all")

  const reused = step("push", undefined, [queueRun])
  reusedPush = reused
  same(
    "a push of the commit the merge queue passed runs no part and no job",
    [partsOn(reused), reused.check, reused["unit-tests"]],
    [[], "[]", "[]"],
  )
  for (const [why, runs] of Object.entries({
    "the queue failed": [{ ...queueRun, conclusion: "failure" }],
    "the queue is still running": [{ ...queueRun, conclusion: null }],
    "the queue tested another commit": [{ ...queueRun, head_sha: "d".repeat(40) }],
    "the queue run was a rerun": [{ ...queueRun, run_attempt: 2 }],
    "the run was a pull request's": [{ ...queueRun, event: "pull_request" }],
    "GitHub does not answer": "unreachable",
  }))
    same(`a push runs every part when ${why}`, everyPartAndJob(step("push", undefined, runs), why), [ciParts, everyJob])
  same(
    "a merge queue run never reuses another run",
    everyPartAndJob(step("merge_group", undefined, [queueRun]), "merge_group"),
    [ciParts, everyJob],
  )

  git(repo, "checkout", "-q", "--orphan", "lonely")
  git(repo, "commit", "-q", "--allow-empty", "-m", "no parent")
  same("a diff that cannot be read runs every part", partsOn(step("pull_request")), ciParts)
} finally {
  fs.rmSync(repo, { recursive: true, force: true })
}

same("the changes job runs on every event", changes.if, undefined)
same("the changes job reads the merge commit and its first parent", changes.steps[0].with, { "fetch-depth": 2 })
same("the changes job uses the one action", mapStep.uses, "./.github/actions/ci-changes")
same(
  "the changes job hands out each part, the specs to model check, the journey names, the unit test folders, the check jobs and whether a queue run passed",
  Object.keys(changes.outputs),
  [...ciParts, "model-specs", "journey-names", "unit-tests", "styles", "check"],
)
same("the action exposes the same outputs", Object.keys(action.outputs), [
  ...ciParts,
  "model-specs",
  "journey-names",
  "unit-tests",
  "styles",
  "check",
])
same("the workflow keeps no second copy of a path list", JSON.stringify(workflow).includes("git diff --quiet"), false)

const check = workflow.jobs.check
same(
  "the check jobs are the ones changes lists",
  check.strategy.matrix.include,
  "${{ fromJSON(needs.changes.outputs.check) }}",
)
same("check waits for changes", check.needs, "changes")
same(
  "check is skipped only when changes lists no check job",
  check.if,
  "${{ !cancelled() && needs.changes.outputs.check != '[]' }}",
)
same(
  "every check job names a part the map decides",
  checkJobs.every((job) => ciParts.includes(job.part)),
  true,
)
const partCheck = check.steps.find((step) => (step.run ?? "").startsWith("pnpm check --part="))
same("the source part runs the unit test folders and model check that changes chose", partCheck.env, {
  AIRDESIGN_UNIT_TESTS: "${{ matrix.unitTests || needs.changes.outputs.unit-tests }}",
  AIRDESIGN_MODEL_CHECK: "${{ needs.changes.outputs.model-check }}",
  AIRDESIGN_MODEL_SPECS: "${{ needs.changes.outputs.model-specs }}",
  AIRDESIGN_BROWSER_SPECS: "${{ toJSON(matrix.browserSpecs) }}",
  AIRDESIGN_STYLES: "${{ needs.changes.outputs.styles }}",
})

const saveSpecCache = check.steps.find(
  (step) => step.uses?.startsWith("actions/cache/save@") && step.with.path === "~/.cache/airdesign/spec-results",
)
same(
  "only a successful model check can save the exact spec key",
  saveSpecCache.if,
  "success() && steps.work.outputs.needed == 'true' && matrix.specCache && needs.changes.outputs.model-check == 'true' && steps.work-cache.outputs.cache-hit != 'true'",
)

const gated = {
  journeys:
    "${{ !cancelled() && github.event_name != 'push' && (needs.changes.outputs.journeys != 'false' || needs.changes.outputs.self-host == 'true') }}",
}
for (const [job, condition] of Object.entries(gated)) {
  same(
    `${job} runs unless changes said its part is false, so a missing output runs it`,
    workflow.jobs[job].if,
    condition,
  )
  same(`${job} waits for changes`, [workflow.jobs[job].needs].flat().includes("changes"), true)
}
const runs = (condition, said, event = "pull_request") =>
  new Function(
    `return ${condition
      .replace(/^\$\{\{\s*|\s*\}\}$/g, "")
      .replaceAll("!cancelled()", "true")
      .replaceAll("github.event_name", JSON.stringify(event))
      .replaceAll(/needs\.changes\.outputs\.([\w-]+)/g, (_, part) => JSON.stringify(said[part] ?? ""))}`,
  )()
same("journeys do not run on a push to main", runs(gated.journeys, { journeys: "true" }, "push"), false)
same("journeys run in the merge queue", runs(gated.journeys, { journeys: "true" }, "merge_group"), true)
same("a missing check list does not skip check", runs(check.if, {}), true)

const verdict = workflow.jobs.ci.steps.find((step) => step.env?.RESULTS !== undefined)
same("the verdict reads every result and the event", verdict.env, {
  RESULTS: "${{ toJSON(needs) }}",
  EVENT_NAME: "${{ github.event_name }}",
})
same("ci waits for every part", workflow.jobs.ci.needs.toSorted(), ["changes", "check", "journeys"])
const said = (parts, jobs = checkJobs.filter((job) => parts[job.part] === "true")) => ({
  ...Object.fromEntries(ciParts.map((part) => [part, parts[part] ?? "false"])),
  check: JSON.stringify(jobs),
})
const passes = (results, event = "pull_request") => {
  const outcome = spawnSync("bash", ["-e", "-c", verdict.run], {
    encoding: "utf8",
    env: { ...process.env, RESULTS: JSON.stringify(results), EVENT_NAME: event },
  })
  return outcome.status === 0
}
const all = Object.fromEntries(ciParts.map((part) => [part, "true"]))
const ran = (outputs, results = {}) => ({
  changes: { result: "success", outputs },
  check: { result: "success" },
  journeys: { result: "success" },
  ...results,
})
const docsOnly = said({ source: "true", scripts: "true" })
same("ci passes when every part ran and passed", passes(ran(said(all))), true)
same(
  "ci passes a docs-only change whose journeys changes skipped",
  passes(ran(docsOnly, { journeys: { result: "skipped" } })),
  true,
)
same(
  "ci fails when changes required PDF but omitted the PDF job",
  passes(
    ran(
      said(
        all,
        checkJobs.map(({ also, ...job }) => job),
      ),
    ),
  ),
  false,
)
same(
  "ci passes PDF run in the scripts job, and PDF alone in a job of its own part",
  [
    passes(ran(said({ ...all, pdf: "true" }))),
    passes(ran(said({ source: "true", pdf: "true" }, [{ part: "source" }, { part: "pdf" }]))),
  ],
  [true, true],
)
same(
  "ci fails skipped journeys that changes said must run",
  passes(ran(said(all), { journeys: { result: "skipped" } })),
  false,
)
same(
  "ci passes skipped journeys on a push to main",
  passes(ran(said(all), { journeys: { result: "skipped" } }), "push"),
  true,
)
same(
  "ci passes a skipped check job only when changes listed no check job",
  [
    passes(ran(said({}), { check: { result: "skipped" }, journeys: { result: "skipped" } })),
    passes(ran(docsOnly, { check: { result: "skipped" }, journeys: { result: "skipped" } })),
  ],
  [true, false],
)
same(
  "ci fails when changes said browser runs and left the browser jobs out of the list",
  passes(
    ran(
      said(
        all,
        checkJobs.filter((job) => job.part !== "browser"),
      ),
    ),
  ),
  false,
)
same(
  "ci passes a push that reuses the merge queue's run",
  passes(ran(reusedPush, { check: { result: "skipped" }, journeys: { result: "skipped" } }), "push"),
  true,
)
same("ci fails when changes failed", passes(ran(said(all), { changes: { result: "failure", outputs: {} } })), false)
same(
  "ci fails when changes was skipped",
  passes(ran(said(all), { changes: { result: "skipped", outputs: {} } })),
  false,
)
same("ci fails when changes gave no check list", passes(ran({ ...said(all), check: "" })), false)
same("ci fails when a check job failed", passes(ran(said(all), { check: { result: "failure" } })), false)
same(
  "ci fails when the journeys failed or were cancelled",
  ["failure", "cancelled"].map((result) => passes(ran(said(all), { journeys: { result } }))),
  [false, false],
)

console.log("ci-changes: all assertions passed")
