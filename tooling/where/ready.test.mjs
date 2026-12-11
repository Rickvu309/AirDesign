import fs from "node:fs"
import { same } from "../shared/same.mjs"
import { parseArgs, where } from "./where.mjs"

const repository = "Owner/AirDesign"
const head = "a".repeat(40)
const moved = "c".repeat(40)
const ok = (stdout = "") => ({ status: 0, stdout, stderr: "" })
const fixture = (name) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")

const check = (name, fields = {}) => ({
  __typename: "CheckRun",
  name,
  workflowName: "ci",
  status: "COMPLETED",
  conclusion: "SUCCESS",
  startedAt: "2026-12-09T03:00:00Z",
  detailsUrl: `https://github.com/${repository}/actions/runs/1/job/${name === "check (source 2/6)" ? 7 : 8}`,
  ...fields,
})

const pull = (checks, fields = {}) => ({
  number: 41,
  state: "OPEN",
  headRefOid: head,
  statusCheckRollup: checks,
  ...fields,
})

const ourRepository = 1442933337
const ownRun = {
  id: 20,
  event: "pull_request",
  head,
  conclusion: "success",
  repository: ourRepository,
  headRepository: ourRepository,
  pulls: [{ number: 41, base: ourRepository }],
}

const forge = (answers, annotations = [], runs = [ownRun]) => {
  const asked = []
  let at = 0
  const gh = (args) => {
    const said = args.join(" ")
    asked.push(said)
    if (said.startsWith("pr view 41")) {
      const answer = answers[Math.min(at, answers.length - 1)]
      at += 1
      return ok(JSON.stringify(answer))
    }
    if (said.startsWith("api repos/Owner/AirDesign/pulls?head="))
      return ok(JSON.stringify([{ number: 41, headRefName: "stage-columns", isCrossRepository: false }]))
    const runHead = /actions\/workflows\/ci\.yml\/runs\?head_sha=(\w+)/.exec(said)?.[1]
    if (runHead !== undefined) return ok(JSON.stringify(runs.map((run) => ({ ...run, head: runHead }))))
    if (said.startsWith(`api repos/Owner/AirDesign/commits/${head}/check-runs`))
      return ok(JSON.stringify(annotations.length === 0 ? [] : [{ id: 5, url: "https://github.com/run/1/job/5" }]))
    if (said.startsWith("api repos/Owner/AirDesign/check-runs/5/annotations")) return ok(JSON.stringify(annotations))
    if (said.includes("/actions/jobs/7/logs")) return ok(fixture("unit-job-verdict-ceiling.log"))
    if (said.includes("/actions/jobs/9/logs")) return ok("2026-12-09T03:00:00Z ##[group]Run node x.mjs\n")
    return { status: 1, stdout: "", stderr: `no recorded answer for gh ${said}` }
  }
  return { gh, asked, reads: () => at }
}

const git = (args) => {
  const said = args.join(" ")
  if (said === "remote get-url origin") return ok(`git@github.com:${repository}.git\n`)
  if (said === "rev-parse --abbrev-ref HEAD") return ok("stage-columns\n")
  return { status: 1, stdout: "", stderr: `no recorded answer for git ${said}` }
}

const ready = async (argv, answers, annotations, runs) => {
  const lines = []
  let clock = Date.parse("2026-12-09T03:10:00Z")
  const github = forge(answers, annotations, runs)
  const code = await where({
    args: parseArgs(["--ready", ...argv]),
    git,
    gh: github.gh,
    root: "/nowhere",
    say: (text) => lines.push(text),
    now: () => new Date(clock).toISOString(),
    sleep: async (ms) => {
      clock += ms
    },
  })
  return { code, lines, reads: github.reads() }
}

const green = await ready(["41"], [pull([check("bar"), check("ci"), check("mutation")])])
same("every check green is READY", green.lines, [`READY 41 ${head}`])
same("and exits 0", green.code, 0)

const queued = await ready(
  ["41"],
  [
    pull([check("bar"), check("ci", { status: "QUEUED", conclusion: null })]),
    pull([check("bar"), check("ci", { status: "IN_PROGRESS", conclusion: null })]),
    pull([check("bar"), check("ci")]),
  ],
)
same("a queued check is waited for", queued.lines, [`READY 41 ${head}`])
same("until it ends", queued.reads, 3)

const fresh = await ready(
  [],
  [
    pull([
      check("ci", { conclusion: "FAILURE", startedAt: "2026-12-09T03:00:00Z" }),
      check("ci", { startedAt: "2026-12-09T03:20:00Z" }),
    ]),
  ],
)
same("a failed run then a green fresh run on the same head is READY", fresh.lines, [`READY 41 ${head}`])

const freshQueued = await ready(
  ["41", "--timeout", "30"],
  [
    pull([
      check("ci", { conclusion: "FAILURE", startedAt: "2026-12-09T03:00:00Z" }),
      check("ci", { status: "QUEUED", conclusion: null, startedAt: null }),
    ]),
  ],
)
same("a fresh run still queued is waited for, not judged by the old red", freshQueued.code, 2)
same("and says what it waits for", freshQueued.lines, [
  `WAITING 41 ${head}: 1 check (ci) still running after 30 s. Run again: pnpm where --ready 41`,
])

const skipped = await ready(["41"], [pull([check("ci"), check("journeys", { conclusion: "SKIPPED" })])])
same("a skipped check counts as passed", skipped.lines, [`READY 41 ${head}`])

const headMoved = await ready(
  ["41"],
  [pull([check("ci", { status: "IN_PROGRESS", conclusion: null })]), pull([check("ci")], { headRefOid: moved })],
)
same("a head that moves while waiting is named, and the line is for the new head", headMoved.lines, [
  `head moved from ${head.slice(0, 10)} to ${moved.slice(0, 10)} while waiting; now waiting on the new head`,
  `READY 41 ${moved}`,
])

const merged = await ready(["41"], [pull([check("ci")], { state: "MERGED" })])
same("a merged pull request is not handed in", merged.lines, [
  `NOT READY 41 ${head}: merged already, nothing to hand in`,
])
same("and exits 1", merged.code, 1)

const red = await ready(["41"], [pull([check("ci"), check("check (source 2/6)", { conclusion: "FAILURE" })])])
same("a red check is NOT READY", red.code, 1)
same("with the failing check, the first failing test and the file to open", red.lines, [
  `NOT READY 41 ${head}`,
  "  check (source 2/6): failure, open packages/taste/src/verdict-ceiling.test.ts › keeps the failing verdict pairs at or below the recorded ceiling and counts the provisional ones",
  "    AssertionError: expected '114 failing verdict pairs, above the …' to be undefined",
])

const expected = await ready(
  ["41", "--expect-red", "mutation=its two survivors are listed in the body"],
  [pull([check("ci"), check("mutation", { conclusion: "FAILURE" })])],
)
same("a red check given with --expect-red is READY-EXCEPT", expected.lines, [
  `READY-EXCEPT 41 ${head} mutation`,
  "  expected red mutation: its two survivors are listed in the body",
])
same("and exits 0", expected.code, 0)

const shard = await ready(
  ["41", "--expect-red", "check (source)=verdict-ceiling waits on paid judging"],
  [pull([check("ci", { conclusion: "FAILURE" }), check("check (source 2/6)", { conclusion: "FAILURE" })])],
)
same("an expected check is named without its shard, and ci red only for it follows it", shard.lines, [
  `READY-EXCEPT 41 ${head} ci, check (source 2/6)`,
  "  ci is red because the expected checks are",
  "  expected red check (source 2/6): verdict-ceiling waits on paid judging",
])

const redWithCi = await ready(
  ["41"],
  [pull([check("ci", { conclusion: "FAILURE" }), check("check (source 2/6)", { conclusion: "FAILURE" })])],
)
same("ci red because of another red check is not listed again", redWithCi.lines.length, 3)

const silent = await ready(
  ["41"],
  [
    pull([
      check("mutation", { conclusion: "FAILURE", detailsUrl: `https://github.com/${repository}/actions/runs/1/job/9` }),
    ]),
  ],
)
same("a red check whose log names nothing says so once", silent.lines, [
  `NOT READY 41 ${head}`,
  "  mutation: failure, the log names no failed test or step",
])

const otherRed = await ready(
  ["41", "--expect-red", "mutation=survivors"],
  [pull([check("mutation", { conclusion: "FAILURE" }), check("bar", { conclusion: "FAILURE", detailsUrl: "u" })])],
)
same("a red check not given is still NOT READY", otherRed.lines, [`NOT READY 41 ${head}`, "  bar: failure, u"])

same(
  "--expect-red needs a reason",
  parseArgs(["--ready", "--expect-red", "mutation"]).fault,
  "--expect-red takes <check>=<why>, such as mutation=its survivors are listed in the body",
)
same(
  "--expect-red goes with --ready",
  parseArgs(["--expect-red", "mutation=x"]).fault,
  "--expect-red goes with --ready",
)

const folded = [pull([check("bar"), check("ci"), check("check (source)")])]
const softRed = await ready(["41"], folded, ["mutation"])
same("a green check whose folded part reported a failure is NOT READY, named by that part", softRed.lines, [
  `NOT READY 41 ${head}`,
  "  mutation: failure, https://github.com/run/1/job/5",
])
same(
  "a folded part's failure takes --expect-red by its own name",
  (await ready(["41", "--expect-red", "mutation=survivors listed"], folded, ["mutation"])).lines,
  [`READY-EXCEPT 41 ${head} mutation`, "  expected red mutation: survivors listed"],
)
same(
  "a failure annotation from any other title leaves a green check green",
  (await ready(["41"], folded, ["Process completed with exit code 1."])).lines,
  [`READY 41 ${head}`],
)

const conflicting = await ready(["41"], [pull([check("bar")], { mergeable: "CONFLICTING" })])
same("a head that conflicts with main is NOT READY, though every check on it is green", conflicting.lines, [
  `NOT READY 41 ${head}: it conflicts with main, and GitHub starts no ci run on a conflicting head. Rebase onto origin/main and push`,
])
same("and exits 1", conflicting.code, 1)

const untested = await ready(["41", "--timeout", "30"], [pull([check("bar", { workflowName: "bar" })])])
same("a head with green checks but no ci run is waited for, never READY", untested.lines, [
  `WAITING 41 ${head}: ci, which has not started on this head, still running after 30 s. Run again: pnpm where --ready 41`,
])
same("and exits 2", untested.code, 2)

const forkRun = { ...ownRun, id: 30, headRepository: 99, pulls: [] }
const overridden = await ready(
  ["41"],
  [pull([check("bar"), check("ci")])],
  [],
  [forkRun, { ...ownRun, id: 25, conclusion: "failure" }, ownRun],
)
same(
  "a fork's passing ci on this head after the head's own run failed is NOT READY, naming the own run",
  [
    overridden.code,
    overridden.lines[0]?.startsWith(
      `NOT READY 41 ${head}: the newest ci run of aaaaaaaa from a branch of this repository, run 25, failure`,
    ),
  ],
  [1, true],
)
const forkOnly = await ready(["41"], [pull([check("bar"), check("ci")])], [], [forkRun])
same(
  "a pull request whose ci ran only from a fork is NOT READY and says how a collaborator lands it",
  [forkOnly.code, forkOnly.lines[0]?.includes(`git push origin ${head}:refs/heads/<branch>`)],
  [1, true],
)
