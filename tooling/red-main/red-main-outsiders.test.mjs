import { openIssuesAnswer, openIssuesPattern } from "../fresh-run/open-issues-fake.mjs"
import {
  callName,
  history,
  io,
  logs,
  mainUpTo,
  mainWith,
  ok,
  recorder,
  repository,
  revertRuns,
  revertRunsPattern,
  same,
  upTo,
} from "./red-main-replay.mjs"
import { redMainBot } from "./red-main-revert.mjs"
import { recordRace } from "../fresh-run/race-issue.mjs"

const [, , flake, toolKeys] = history.windows
const gestureSizeAtLine =
  "Race: tests/browser/gesture-size.spec.ts:82 › a table resizes by its corner and by Width, scales its columns and rows, and exports at the size kept @export"
const plantedRace = [
  {
    number: 1301,
    title: gestureSizeAtLine,
    url: "https://github.com/Rickvu309/AirDesign/issues/1301",
    author: "stranger",
    association: "NONE",
  },
  {
    number: 1302,
    title: gestureSizeAtLine,
    url: "https://github.com/Rickvu309/AirDesign/pull/1302",
    author: "github-actions[bot]",
    association: "NONE",
    pull: true,
  },
]
const strangerRace = recorder([
  [/^gh issue list/, () => ok(JSON.stringify(plantedRace.map(({ number, title, url }) => ({ number, title, url }))))],
  [openIssuesPattern, () => ok(openIssuesAnswer(plantedRace))],
  ...mainUpTo(flake, "a56ac0a"),
  [/^owner api repos\/\S+\/pulls\?head=/, () => ok("[]")],
])
await redMainBot({
  repository,
  event: { id: 43778249943, event: "push", branch: "main", sha: flake.commits[3], conclusion: "failure" },
  io: io(strangerRace),
})
same(
  "a Race: issue an outsider opened, or a pull request with that title, holds no revert and takes no comment",
  [
    strangerRace.calls
      .filter((call) => call.args[0] === "issue" && call.args[1] === "comment")
      .map((call) => call.args[2]),
    strangerRace.calls.filter((call) => call.who === "owner").map(callName),
  ],
  [[], ["pulls of branch", "pr create"]],
)

const writerRace = recorder([
  [
    openIssuesPattern,
    () => ok(openIssuesAnswer([{ ...plantedRace[0], author: "a-writer", association: "COLLABORATOR" }])),
  ],
  ...mainUpTo(flake, "a56ac0a"),
])
await redMainBot({
  repository,
  event: { id: 43778249943, event: "push", branch: "main", sha: flake.commits[3], conclusion: "failure" },
  io: io(writerRace),
})
same(
  "a Race: issue a collaborator opened still holds the revert",
  [
    writerRace.calls
      .filter((call) => call.args[0] === "issue" && call.args[1] === "comment")
      .map((call) => call.args[2]),
    writerRace.calls.some((call) => call.who === "owner"),
  ],
  [["1301"], false],
)

const filed = []
const landGh = (args, input) => {
  filed.push({ args, input })
  if (args[0] === "issue" && args[1] === "list")
    return ok(JSON.stringify(plantedRace.map(({ number, title, url }) => ({ number, title, url }))))
  if (openIssuesPattern.test(`gh ${args.join(" ")}`)) return ok(openIssuesAnswer(plantedRace))
  if (args[0] === "api" && args[1] === "graphql") return ok(JSON.stringify({ data: { search: { nodes: [] } } }))
  if (args[0] === "issue" && args[1] === "create") return ok("https://github.com/Rickvu309/AirDesign/issues/1400\n")
  return ok("")
}
const kept = recordRace({
  gh: landGh,
  repository,
  test: { file: "tests/browser/gesture-size.spec.ts", line: 82, name: gestureSizeAtLine.split(" › ")[1] },
  excerpt: "Timed out",
  commit: "a".repeat(40),
  seen: "in ci run 1",
})
same(
  "land files its own race issue beside an outsider's issue of the same title, and comments on no outsider's issue",
  [kept, filed.filter((call) => call.args[0] === "issue" && call.args[1] !== "list").map((call) => call.args[1])],
  [{ url: "https://github.com/Rickvu309/AirDesign/issues/1400" }, ["create"]],
)

const secondRed = { id: 44750000001, sha: toolKeys.commits[2], status: "completed", conclusion: "failure" }
logs[secondRed.id] = logs[44748130700]
const revertHead = "f".repeat(40)
const revertRunsSeen = [
  { id: 10, head: revertHead, conclusion: "success", headRepository: 99 },
  { id: 9, head: revertHead, status: "in_progress", conclusion: null },
]
const forkPassed = recorder([
  [
    /^gh run list .*--branch red-main\/revert-/,
    () =>
      ok(
        JSON.stringify(
          revertRunsSeen.map((run) => ({
            databaseId: run.id,
            headSha: run.head,
            status: run.status ?? "completed",
            conclusion: run.conclusion,
          })),
        ),
      ),
  ],
  [revertRunsPattern, () => revertRuns(revertRunsSeen)],
  ...mainWith(toolKeys, [...upTo(toolKeys, "9362c74"), secondRed]),
  [
    /^owner api repos\/\S+\/pulls\?head=/,
    () =>
      ok(
        JSON.stringify([
          {
            number: 1073,
            state: "OPEN",
            url: "u",
            headRefOid: revertHead,
            isCrossRepository: false,
            baseRefName: "main",
          },
        ]),
      ),
  ],
])
await redMainBot({
  repository,
  event: { id: secondRed.id, event: "push", branch: "main", sha: secondRed.sha, conclusion: "failure" },
  io: io(forkPassed),
})
same(
  "a fork's passing ci run on the revert's head and branch name does not stand in for the revert's own ci, which still runs",
  forkPassed.calls.filter((call) => call.args[0] === "pr" && call.args[1] === "merge").length,
  0,
)
