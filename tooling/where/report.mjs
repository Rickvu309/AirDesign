import { unlessHeld } from "./held.mjs"
import { jobsReachedBy } from "../test-selection/change-map.mjs"
import { pullFiles } from "../../scripts/fresh-run.mjs"
import { failedJobLogs } from "../../scripts/job-logs.mjs"
import { busy, failedJob, localState } from "./local.mjs"
import {
  failedJobsArgs,
  failuresOf,
  filesArgs,
  findPull,
  freshRunOf,
  judgeFailures,
  mainArgs,
  mainState,
  pullArgs,
  pullRuns,
  runsArgs,
  repositoryOf,
  runSummary,
  SetupError,
  warmable,
  warmLogs,
} from "./remote.mjs"

const loadChangeGraph = () => jobsReachedBy([])

const failureReport = async ({ gh, repository, run, files, now }) => {
  const listing = gh.warm([failedJobsArgs(repository, run)])
  loadChangeGraph()
  await listing
  const listed = gh(failedJobsArgs(repository, run))
  if (listed.status === 0) await warmLogs({ gh, repository, jobs: JSON.parse(listed.stdout || "[]") })
  const { jobs, warnings } = failedJobLogs({ repository, run, gh })
  const main = jobs.length === 0 ? {} : mainState({ gh, repository })
  return {
    run: runSummary(run, repository, now),
    jobs,
    warnings,
    main: main.run === undefined ? undefined : runSummary(main.run, repository, now),
    failures: judgeFailures({ failures: failuresOf(jobs), files, mainKeys: main.keys }),
  }
}

const strip = ({ jobs, ...rest }) => rest

const remoteState = async ({ gh, repository, local, number, now }) => {
  if (local?.branch === null) return {}
  await gh.warm([pullArgs({ repository, branch: local?.branch, number }), mainArgs(repository)])
  const pull = findPull({ gh, repository, branch: local?.branch, number })
  if (pull === undefined) return {}
  await gh.warm([runsArgs(repository, pull), ...(local === undefined ? [filesArgs(repository, pull.number)] : [])])
  const runs = pullRuns({ gh, repository, pull })
  const headRun = runs.filter((run) => run.head === pull.head).sort((a, b) => b.id - a.id)[0]
  const ci = headRun === undefined ? undefined : runSummary(headRun, repository, now)
  const files =
    local === undefined
      ? pullFiles({ gh, repository, number: pull.number })
      : local.changed.flatMap((group) => group.files)
  const watched = ci !== undefined && ["red", "running"].includes(ci.state) ? headRun : undefined
  const failed = watched === undefined ? undefined : await failureReport({ gh, repository, run: watched, files, now })
  const red = failed !== undefined && failed.jobs.length > 0 ? failed : undefined
  const fresh =
    red !== undefined && pull.state === "OPEN" && ci.state === "red"
      ? freshRunOf({ gh, repository, number: pull.number, head: pull.head, jobs: red.jobs, files })
      : undefined
  const lastRedRun =
    pull.state !== "OPEN" && red === undefined
      ? runs.find((run) => runSummary(run, repository, now).state === "red")
      : undefined
  const lastRed =
    lastRedRun === undefined ? undefined : await failureReport({ gh, repository, run: lastRedRun, files, now })
  return {
    pull,
    ci,
    ...(red === undefined ? {} : { failures: strip(red) }),
    ...(fresh === undefined ? {} : { fresh }),
    ...(lastRed === undefined ? {} : { lastRed: strip(lastRed) }),
  }
}

const firstOwned = (failures) =>
  failures.find((failure) => failure.reached.startsWith("yes")) ??
  failures.find((failure) => !failure.onMain) ??
  failures[0]

const fixLine = (failure) =>
  `fix ${failure.file ?? failure.step ?? failure.jobs[0]}${failure.name === undefined ? "" : `: ${failure.name}`}, then pnpm gate && pnpm land`

const landVerdict = ({ local, pull, ci, failures, fresh }) => {
  const own = local !== undefined
  if (own && local.branch === null) return { exit: 1, next: "no branch is checked out. Make one: git switch -c <name>" }
  if (pull?.state === "MERGED") return { exit: 0, next: own ? "merged. Clean up: pnpm sweep --apply" : "merged" }
  if (pull?.state === "CLOSED") return { exit: 0, next: "closed without merging" }
  const conflicts = own ? local.conflicts.length > 0 : pull?.mergeable === "CONFLICTING"
  if (conflicts) return { exit: 1, next: "git fetch origin main && git rebase origin/main && pnpm gate && pnpm land" }
  if (own && pull !== undefined && pull.head !== local.head)
    return { exit: 1, next: "the pull request's head is not this commit. Push it: pnpm gate && pnpm land" }
  if (failures !== undefined && ci?.state === "red") {
    const listed = failures.failures
    if (listed.length > 0 && listed.every((failure) => failure.onMain))
      return {
        exit: 1,
        next: "main fails the same tests. pnpm land waits for main to go green, then takes a run on it",
      }
    if (fresh?.take)
      return { exit: 1, next: "pnpm land (it takes the one fresh run: the failures are outside this change)" }
    return { exit: 1, next: fixLine(firstOwned(listed)) }
  }
  if (own && busy(local)) return { exit: 0, next: "pnpm where --wait" }
  const job = own ? failedJob(local) : undefined
  if (job !== undefined)
    return {
      exit: 1,
      next: `the detached job ${job.command} ${job.state === "died" ? "died with no exit code" : `ended exit ${job.code}`}. Read its output: tail -n 80 ${job.log}`,
    }
  if (ci?.state === "running" || ci?.state === "queued") return { exit: 0, next: "pnpm where --wait" }
  if (ci?.state === "cancelled" && pull?.state === "OPEN")
    return {
      exit: 1,
      next: `ci was cancelled on this head and no run replaced it. Start one: gh pr close ${pull.number} && gh pr reopen ${pull.number}, then pnpm where --wait. Never gh run rerun`,
    }
  if (ci !== undefined && ci.state !== "green")
    return { exit: 1, next: `ci ended ${ci.state} on this head. Read it: gh run view ${ci.id}` }
  if (pull?.state === "OPEN" && ci === undefined)
    return { exit: 0, next: "no ci run on this head yet: pnpm where --wait" }
  if (pull?.state === "OPEN") return { exit: 0, next: "ci is green. pnpm land merges it" }
  if (own && local.dirty.length > 0) return { exit: 0, next: "commit the changes, then pnpm gate" }
  if (own && local.ahead > 0) return { exit: 0, next: 'pnpm gate, then pnpm land --title "<title>" --body-file <file>' }
  return { exit: 0, next: "nothing to do" }
}

export const verdict = (report) => {
  const said = landVerdict(report)
  return { ...said, next: unlessHeld(said.next, report.pull?.held) }
}

export const buildReport = async ({
  git,
  gh,
  ask,
  root,
  number,
  now = () => new Date().toISOString(),
  remote = true,
  machine,
  detachFolder,
  proc,
}) => {
  const local = number === undefined ? localState({ git, root, machine, detachFolder, proc }) : undefined
  const origin = git(["remote", "get-url", "origin"])
  const repository = origin.status === 0 ? repositoryOf(origin.stdout) : undefined
  if (repository === undefined)
    throw new SetupError("origin is not a GitHub repository. Run where inside an AirDesign checkout.")
  const state = remote ? await remoteState({ gh: warmable(gh, ask), repository, local, number, now: now() }) : {}
  const report = {
    repository,
    ...(remote ? {} : { offline: true }),
    ...(local === undefined ? {} : { local }),
    ...state,
  }
  return { ...report, ...verdict(report) }
}

export const localMotion = "a job of this worktree"

export const inMotion = (report, { started, now }) => {
  if (busy(report.local)) return localMotion
  if (report.ci?.state === "running" || report.ci?.state === "queued") return "the ci run of the head"
  const fresh = Date.parse(now) - Date.parse(started) < 180000
  if (report.pull?.state === "OPEN" && report.ci === undefined && fresh) return "a ci run to start on the head"
  return undefined
}
