import fs from "node:fs"
import { followPull } from "./land-follow.mjs"
import { mainRules } from "../land/land-harness.mjs"

const same = (what, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}\n${JSON.stringify(actual, null, 1)}\n${JSON.stringify(expected, null, 1)}`)
  }
}
const fixture = (name) => fs.readFileSync(new URL(`../land/land-fixtures/${name}`, import.meta.url), "utf8")
const ok = (stdout) => ({ status: 0, stdout, stderr: "" })

const pass = [{ __typename: "CheckRun", name: "ci", conclusion: "SUCCESS", status: "COMPLETED" }]
const running = [{ __typename: "CheckRun", name: "ci", conclusion: null, status: "IN_PROGRESS" }]
const fail = [{ __typename: "CheckRun", name: "ci", conclusion: "FAILURE", status: "COMPLETED" }]

const answer = ({ armed = false, merged = false, contexts = pass, mergeable = "MERGEABLE", mergeCommit = null } = {}) =>
  JSON.stringify({
    data: {
      repository: {
        pullRequest: {
          state: merged ? "MERGED" : "OPEN",
          merged,
          baseRefName: "main",
          headRefOid: "aaaa1111",
          mergeCommit,
          mergeable,
          mergeStateStatus: "CLEAN",
          autoMergeRequest: armed ? { enabledAt: "x", mergeMethod: "REBASE" } : null,
          commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS", contexts: { nodes: contexts } } } }] },
        },
        ref: mainRules(),
      },
    },
  })

const follow = async ({ reads, runs = [], merge, env = {} }) => {
  const said = []
  const asked = []
  let clock = 0
  let at = 0
  const code = await followPull({
    number: 394,
    branch: "land-command",
    repository: "Rickvu309/AirDesign",
    read: () => reads[Math.min(at++, reads.length - 1)],
    gh: (args) => {
      asked.push(args.join(" "))
      if (args[1]?.endsWith("/jobs?per_page=100")) return ok('[{"id":135322156039,"name":"check (source)"}]')
      if (args[1]?.endsWith("/jobs/135322156039/logs")) return ok(fixture("vitest-failed.log"))
      if (args[1]?.includes("/actions/workflows/ci.yml/runs")) return ok(JSON.stringify(runs))
      if (args[1]?.endsWith("/artifacts")) return ok("test-results-check-main\n")
      return ok("")
    },
    git: (args) => ({ status: 0, stdout: args[0] === "rev-list" ? "0\n" : "", stderr: "" }),
    sleep: (ms) => {
      clock += ms
    },
    now: () => clock,
    say: (line) => said.push(line),
    interval: 30000,
    limitMs: 3600000,
    merge,
    env,
  })
  return { code, said, asked }
}

const merged = await follow({ reads: [answer({ contexts: running }), answer({ merged: true })] })
same("a pull request that merges ends the follow with 0", merged.code, 0)
same("each state is said once, in order", merged.said, [
  "follow: required checks are running: ci; main has no merge queue; land merges the head itself once ci passes and the recheck passes",
  "follow: merged. pull request 394 is on main.",
])

const sentryEnv = { AIRDESIGN_SENTRY_TOKEN: "t", AIRDESIGN_SENTRY_ORG: "o", AIRDESIGN_SENTRY_PROJECT: "p" }
const named = await follow({ reads: [answer({ merged: true, mergeCommit: { oid: "c".repeat(40) } })], env: sentryEnv })
same("with the three Sentry variables set, a merge names the command that reads its errors", named.said, [
  "follow: merged. pull request 394 is on main.",
  `follow: once production serves cccccccccc, read the errors since: pnpm where errors --since ${"c".repeat(40)}`,
])
const unnamed = await follow({
  reads: [answer({ merged: true, mergeCommit: { oid: "c".repeat(40) } })],
  env: { ...sentryEnv, AIRDESIGN_SENTRY_TOKEN: "" },
})
same("without them, nobody is told to run a command that cannot work", unnamed.said, [
  "follow: merged. pull request 394 is on main.",
])

const red = await follow({
  reads: [answer({ contexts: fail })],
  runs: [
    {
      id: 43261070420,
      event: "pull_request",
      branch: "land-command",
      head: "aaaa1111",
      conclusion: "failure",
      createdAt: "2026-11-12T16:30:00Z",
    },
  ],
})
same("a failing check ends the follow with 1", red.code, 1)
same(
  "and the job is never rerun",
  red.asked.some((line) => line.includes("rerun")),
  false,
)
if (!red.said.some((line) => line.includes("agent-commit-race.test.ts")))
  throw new Error("the failed tests are not printed")

const conflicting = await follow({ reads: [answer({ mergeable: "CONFLICTING", contexts: running })] })
same("a conflict ends the follow with 1", conflicting.code, 1)
if (!conflicting.said.at(-1).includes("git rebase origin/main"))
  throw new Error("the conflict does not name the rebase")

const waiting = await follow({ reads: [answer({ contexts: running })] })
same("a pull request that never merges stops at the limit", waiting.code, 1)
if (!waiting.said.at(-1).includes("not merged after 60 minutes"))
  throw new Error(`the limit is not said: ${waiting.said.at(-1)}`)

const mergedBy = []
const disarmed = await follow({
  reads: [answer({ armed: true, contexts: running }), answer()],
  merge: async (pull) => {
    mergedBy.push(pull.head)
    return 0
  },
})
same(
  "with no merge queue, an armed pull request still lands through the recheck",
  [disarmed.code, mergedBy],
  [0, ["aaaa1111"]],
)
same(
  "its auto-merge is switched off first, so GitHub cannot merge it without the recheck",
  disarmed.asked.filter((call) => call.startsWith("pr merge")),
  ["pr merge 394 --disable-auto"],
)
same(
  "and switching it off is not read as someone else disarming it",
  disarmed.said.some((line) => line.includes("was switched off. Arm it again")),
  false,
)

const armedQueue =
  "main has no merge queue, and auto-merge is armed, so GitHub would merge it without the recheck; land switches it off"
const stillArmed = await follow({
  reads: [answer({ armed: true, contexts: running }), answer({ armed: true, contexts: running }), answer()],
  merge: async () => 0,
})
same("an armed queue line is said once while the pull request stays armed", stillArmed.said, [
  `follow: required checks are running: ci; ${armedQueue}`,
  `follow: ${armedQueue}`,
  "follow: required checks passed (ci); main has no merge queue; land merges the head itself once ci passes and the recheck passes",
])

const sameChecks = await follow({
  reads: [
    answer({ contexts: running }),
    answer({ contexts: running }),
    answer({ contexts: running }),
    answer({ merged: true }),
  ],
})
same("an unchanged follow line is said once", sameChecks.said, [
  "follow: required checks are running: ci; main has no merge queue; land merges the head itself once ci passes and the recheck passes",
  "follow: merged. pull request 394 is on main.",
])
