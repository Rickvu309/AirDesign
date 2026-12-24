import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { failedCauses, failedSteps, failedTests } from "../shared/failed-tests.mjs"
import { changedNames } from "../shared/git-files.mjs"
import { pullHoldsPicture } from "../bar/branch-picture.mjs"
import { runner, succeeds } from "../land-pull/land-git.mjs"
import { mainWhenRunStarted } from "../land-follow/land-report.mjs"
import { readPull } from "../land-pull/land-pull.mjs"
import { ownRunsOn, untrustedCi } from "../shared/own-runs.mjs"
import { readCounts, touchesTaste, verdictFault, verdictRecheckNeeded, verdictTest } from "./verdict-guard.mjs"

const short = (sha) => sha.slice(0, 8)
const listed = 8
const gateNotes = /^gate: /
const pathPattern = /(?:[\w@.-]+\/)*[\w@-]+\.(?:tsx?|mts|mjs|cjs|jsx?|json|css|md|ya?ml|sql|astro)\b/g

const forPull = (run, number) =>
  run.conclusion === "success" &&
  (number === undefined || run.pulls.some((pull) => pull.number === number && pull.base === run.repository))

const testedBase = ({ gh, git, repository, head, number, main, runs }) => {
  const run = runs.find((each) => forPull(each, number))
  const fromRun = run === undefined ? undefined : mainWhenRunStarted({ repository, run, gh })
  if (fromRun !== undefined) return { sha: fromRun, how: `ci run ${run.id}` }
  const shared = succeeds(git(["merge-base", head, main]), `could not find where ${short(head)} left main`).trim()
  return {
    sha: shared,
    how: "where the branch left main; no passing ci run of this pull request on this head was found",
  }
}

const commitsBetween = (git, from, to) =>
  succeeds(
    git(["log", "--format=%x01%H%x00%s", "--name-only", "--no-renames", `${from}..${to}`]),
    `could not list ${from}..${to}`,
  )
    .split("\u0001")
    .filter((block) => block.trim() !== "")
    .map((block) => {
      const [first, ...files] = block.split("\n")
      const [sha, subject] = first.split("\u0000")
      return { sha, subject, files: files.filter((file) => file !== "") }
    })

const touches = (commit, paths) =>
  commit.files.some((file) => paths.some((named) => file === named || file.endsWith(`/${named}`)))

const commitLine = ({ sha, subject }) => `  ${short(sha)} ${subject}`

const firstOf = (commits) => [
  ...commits.slice(0, listed).map(commitLine),
  ...(commits.length > listed ? [`  and ${commits.length - listed} more`] : []),
]

const clashLines = (moved, paths) => {
  const named = moved.filter((commit) => touches(commit, paths))
  return named.length > 0
    ? ["It clashes with these commits main gained:", ...firstOf(named)]
    : ["No commit main gained touches a file the failure names. These are the commits main gained:", ...firstOf(moved)]
}

const failureLines = (output) => {
  const tests = failedTests(output).map((test) => `  ${test.file}: ${test.name}${test.error ? ` (${test.error})` : ""}`)
  const causes = failedCauses(output).flatMap((cause) =>
    cause.lines.filter((each) => !gateNotes.test(each)).map((each) => `  ${cause.step}: ${each}`),
  )
  return [...tests, ...causes]
}

const drawn = (file) => /^(packages\/(taste|doom)\/|tooling\/skiair\/|skiair\.config\.mjs$)/.test(file)

const drawsCommit = (commit) => commit.files.some(drawn)

const counted = (count) => `${count} ${count === 1 ? "commit" : "commits"}`

const rebaseAdvice =
  "Nothing merged. Rebase onto the newest main, fix the clash, and land again: git fetch origin main && git rebase origin/main && pnpm land"

export const premergeRecheck = async ({ git, gh, repository, head, number, gate, now = Date.now }) => {
  succeeds(git(["fetch", "origin", "main"]), "could not fetch origin/main")
  const main = succeeds(git(["rev-parse", "--verify", "origin/main^{commit}"]), "could not read origin/main").trim()
  const own = ownRunsOn({ gh, repository, head })
  if (own.why !== undefined) return { ok: false, lines: [`${own.why}. Nothing merged. Run pnpm land --watch again.`] }
  const runs = own.runs
  if (runs[0]?.conclusion !== "success") return { ok: false, lines: [`Nothing merged: ${untrustedCi(head, runs[0])}.`] }
  const tested = testedBase({ gh, git, repository, head, number, main, runs })
  const moved = commitsBetween(git, tested.sha, main)
  const since = `ci tested ${short(head)} on main ${short(tested.sha)} (${tested.how})`
  if (moved.length === 0)
    return { ok: true, main, lines: [`${since}, and main has not moved past it; nothing to recheck`] }
  const gained = `${since}; main has gained ${counted(moved.length)} since`
  const merged = git(["merge-tree", "--write-tree", "--name-only", main, head])
  if (merged.status === 1) {
    const [, ...rest] = merged.stdout.split("\n")
    const files = rest.slice(0, rest.indexOf("")).filter((file) => file !== "")
    return {
      ok: false,
      main,
      lines: [
        `${short(head)} conflicts with origin/main ${short(main)} in ${files.join(", ")}. ${gained}.`,
        ...clashLines(moved, files),
        rebaseAdvice,
      ],
    }
  }
  const tree = succeeds(merged, `could not merge ${short(head)} with ${short(main)}`)
    .split("\n")[0]
    .trim()
  const commit = succeeds(
    git(["commit-tree", tree, "-p", main, "-m", `Recheck ${head} on ${main}`]),
    "could not write the merged commit",
  ).trim()
  const changed = succeeds(
    git([...changedNames, `${main}...${head}`]),
    `could not list the files ${short(head)} changes`,
  )
    .split("\n")
    .filter((file) => file !== "")
  const verdicts = verdictRecheckNeeded({ changed, moved })
  const drawings = changed.some(drawn) && moved.some(drawsCommit)
  const started = now()
  const ran = await gate({ commit, main, verdicts, drawings })
  const seconds = `${Math.round((now() - started) / 1000)} s`
  const where = `${short(head)} merged with origin/main ${short(main)}`
  if (ran.status === 0 && ran.drawings !== undefined && ran.drawings !== 0)
    return {
      ok: false,
      main,
      lines: [
        `${where} passes pnpm gate but pnpm skiair:all finds a drawing unlike its gold in ${seconds}. ${gained}.`,
        "Main changed what taste or Doom draws after ci ran. After the rebase, run pnpm skiair:all and accept only the units main's change explains. Main gained:",
        ...firstOf(moved.filter(drawsCommit)),
        ...(ran.log === undefined ? [] : [`The whole output is in ${ran.log}`]),
        rebaseAdvice,
      ],
    }
  if (ran.status === 0 && ran.verdicts !== undefined && ran.verdicts.status !== 0)
    return {
      ok: false,
      main,
      lines: [
        `${where} passes pnpm gate but fails the verdict test in ${seconds}. ${gained}.`,
        verdictFault(ran.verdicts.counts ?? {}),
        "Main gained these commits that touch packages/taste:",
        ...firstOf(moved.filter(touchesTaste)),
        rebaseAdvice,
      ],
    }
  if (ran.status === 0)
    return {
      ok: true,
      main,
      lines: [
        `${where} passes pnpm gate${ran.verdicts === undefined ? "" : " and the verdict test"} in ${seconds}. ${gained}.`,
      ],
    }
  const steps = failedSteps(ran.output)
  const failure = failureLines(ran.output)
  const paths = [...new Set(failure.join("\n").match(pathPattern) ?? [])]
  return {
    ok: false,
    main,
    lines: [
      `${where} fails ${steps.length > 0 ? steps.join(", ") : "pnpm gate"} in ${seconds}. ${gained}.`,
      ...failure,
      ...clashLines(moved, paths),
      ...(ran.log === undefined ? [] : [`The whole gate output is in ${ran.log}`]),
      rebaseAdvice,
    ],
  }
}

export const scratchGate =
  ({ git, folder = path.join(os.homedir(), "tmp", "recheck") }) =>
  async ({ commit, main, verdicts = false, drawings = false }) => {
    fs.mkdirSync(folder, { recursive: true })
    const dir = path.join(folder, commit.slice(0, 12))
    const log = `${dir}.log`
    git(["worktree", "remove", "--force", dir])
    succeeds(git(["worktree", "add", "--detach", "--quiet", dir, commit]), "could not add the recheck worktree")
    const remove = () => git(["worktree", "remove", "--force", dir])
    const onSignal = (signal) => {
      remove()
      process.kill(process.pid, signal)
    }
    process.once("SIGINT", onSignal)
    process.once("SIGTERM", onSignal)
    const out = fs.openSync(log, "w")
    const step = (command, args, env = process.env) =>
      new Promise((resolve) => {
        const child = spawn(command, args, { cwd: dir, env, stdio: ["ignore", out, out] })
        child.on("error", () => resolve(1))
        child.on("close", (status) => resolve(status ?? 1))
      })
    const countsFile = `${dir}.counts.json`
    try {
      const installed = await step("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"])
      const status =
        installed === 0 ? await step(process.execPath, ["tooling/gate/gate.mjs", "--base", main, "--all"]) : installed
      const drawn = status === 0 && drawings ? { drawings: await step("pnpm", ["skiair:all"]) } : {}
      if (status !== 0 || !verdicts) return { status, output: fs.readFileSync(log, "utf8"), log, ...drawn }
      const judged = await step("pnpm", ["exec", "vitest", "run", verdictTest], {
        ...process.env,
        VERDICT_COUNTS_FILE: countsFile,
      })
      const counts = readCounts(fs.existsSync(countsFile) ? fs.readFileSync(countsFile, "utf8") : "")
      return { status, output: fs.readFileSync(log, "utf8"), log, verdicts: { status: judged, counts }, ...drawn }
    } finally {
      fs.closeSync(out)
      fs.rmSync(countsFile, { force: true })
      process.off("SIGINT", onSignal)
      process.off("SIGTERM", onSignal)
      remove()
    }
  }

export const mergeArgs = (number, head, { squash = false } = {}) => [
  "pr",
  "merge",
  String(number),
  squash ? "--squash" : "--rebase",
  "--match-head-commit",
  head,
]

export const mergeAttempts = 3

const mainHeadOn = (gh, repository) => {
  const answer = gh(["api", `repos/${repository}/git/ref/heads/main`, "--jq", ".object.sha"])
  return answer.status === 0 ? answer.stdout.trim() : undefined
}

export const mergeAfterRecheck =
  ({ recheck, git, gh, read, repository, number, say, attempts = mergeAttempts }) =>
  async (pull) => {
    const squash = pullHoldsPicture({ git, number, head: pull.head })
    say(`recheck: ci passed on ${short(pull.head)}; checking it against the newest main before the merge`)
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const checked = await recheck({ number, head: pull.head })
      for (const each of checked.lines) say(`recheck: ${each}`)
      if (!checked.ok) return 1
      const tried = `${attempt} of ${attempts}`
      if (checked.main !== undefined) {
        const main = mainHeadOn(gh, repository)
        if (main !== undefined && main !== checked.main) {
          say(
            `recheck: main moved to ${short(main)} while the recheck tested ${short(checked.main)}; rechecking on the newer main (${tried})`,
          )
          continue
        }
      }
      const asked = gh(mergeArgs(number, pull.head, { squash }))
      const after = readPull({ read, repository, number })
      if (after.merged) {
        say(`follow: merged ${short(pull.head)}, the head the recheck tested. pull request ${number} is on main.`)
        return 0
      }
      const refusal = `${asked.stdout}${asked.stderr}`.trim() || "gh said nothing"
      if (after.head !== pull.head) {
        say(
          `follow: pull request ${number} did not merge: its head moved from ${short(pull.head)} to ${short(after.head)}, so the new head needs its own ci. Run pnpm land --watch`,
        )
        return 1
      }
      if (after.state === "CLOSED") {
        say(`follow: pull request ${number} did not merge and is closed: ${refusal}`)
        return 1
      }
      say(`follow: pull request ${number} did not merge: ${refusal}. Rechecking on the newest main (${tried})`)
    }
    say(
      `follow: pull request ${number} is not merged after ${attempts} rechecks, because main kept moving or GitHub kept refusing the merge. Nothing merged untested. Run pnpm land --watch to recheck and merge again.`,
    )
    return 1
  }

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), "..", "..")
  const [head] = process.argv.slice(2)
  if (head === undefined) {
    console.error("usage: node tooling/land-recheck/premerge-recheck.mjs <head>")
    process.exit(1)
  }
  const git = runner("git", root)
  const gh = runner("gh", root)
  const repository = succeeds(
    gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]),
    "could not name the repository",
  ).trim()
  const sha = succeeds(git(["rev-parse", "--verify", `${head}^{commit}`]), `could not read ${head}`).trim()
  const checked = await premergeRecheck({ git, gh, repository, head: sha, gate: scratchGate({ git }) })
  for (const each of checked.lines) console.log(each)
  process.exit(checked.ok ? 0 : 1)
}
