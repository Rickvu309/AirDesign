import { heldPull } from "./held.mjs"
import { jobsReachedBy } from "../test-selection/change-map.mjs"
import {
  failedCauses,
  failedScripts,
  failedSteps,
  failedTests,
  githubErrors,
  unfetchedTools,
} from "../shared/failed-tests.mjs"
import { ownedFailure } from "../fresh-run/failure-owners.mjs"
import { freshRunState, outsideTheDiff } from "../fresh-run/fresh-run.mjs"
import { failedJobLogs } from "../shared/job-logs.mjs"
import { ownPulls, ownPullsArgs } from "../shared/own-pulls.mjs"

export class SetupError extends Error {}

const pullFields = "number,url,title,state,headRefOid,headRefName,createdAt,closedAt,mergedAt,mergeable,isDraft,body"
const runFields =
  "[.workflow_runs[] | {id, head: .head_sha, attempt: .run_attempt, status, conclusion, event, createdAt: .created_at, startedAt: .run_started_at, updatedAt: .updated_at}]"
const redConclusions = new Set(["failure", "timed_out", "startup_failure"])
const metricNoise = / is [\d.]+ and its limit is [\d.]+\. Make it faster\.$|^metric \S+\s+now /

export const repositoryOf = (url) => /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url.trim())?.[1]

const unreachable =
  /dial tcp|no such host|i\/o timeout|connection (?:refused|reset)|TLS handshake|network is unreachable|timed out after/i
const repositoryIn = (args) => args[args.indexOf("--repo") + 1]

const read = (gh, args, what) => {
  const answer = gh(args)
  if (answer.status === 0) return answer.stdout
  const why = `${answer.stderr}${answer.stdout}`.trim().split("\n")[0] || `gh exited ${answer.status}`
  if (/gh auth login|not logged in|authentication|ENOENT/i.test(why))
    throw new SetupError(`gh is not signed in or not installed (${why}). Run: gh auth login`)
  const missing = /Could not resolve to a PullRequest with the number of (\d+)/.exec(why)?.[1]
  if (missing !== undefined)
    throw new SetupError(
      `no pull request ${missing} in ${repositoryIn(args)}. List the open ones: gh pr list --repo ${repositoryIn(args)}`,
    )
  if (unreachable.test(why))
    throw new SetupError(
      `could not read ${what} from GitHub: ${why}. GitHub could not be reached. Run pnpm where --local for this worktree, and pnpm where again once the network is back`,
    )
  throw new SetupError(`could not read ${what} from GitHub: ${why}`)
}

const pullOf = (raw) => ({
  number: raw.number,
  url: raw.url,
  title: raw.title,
  state: raw.state,
  head: raw.headRefOid,
  branch: raw.headRefName,
  createdAt: raw.createdAt,
  closedAt: raw.closedAt || undefined,
  mergeable: raw.mergeable,
  ...(heldPull(raw) === undefined ? {} : { held: heldPull(raw) }),
})

export const pullArgs = ({ repository, branch, number }) =>
  number !== undefined
    ? ["pr", "view", String(number), "--repo", repository, "--json", pullFields]
    : ownPullsArgs({ repository, branch, state: "all" })

export const findPull = ({ gh, repository, branch, number }) => {
  if (number === undefined) {
    const [own] = ownPulls(read(gh, pullArgs({ repository, branch }), `the pull request of ${branch}`))
    return own === undefined ? undefined : findPull({ gh, repository, number: own.number })
  }
  return pullOf(JSON.parse(read(gh, pullArgs({ repository, number }), `pull request ${number}`)))
}

export const runsArgs = (repository, pull) => [
  "api",
  `repos/${repository}/actions/workflows/ci.yml/runs?event=pull_request&per_page=30&branch=${encodeURIComponent(pull.branch)}`,
  "--jq",
  runFields,
]

export const pullRuns = ({ gh, repository, pull }) =>
  JSON.parse(read(gh, runsArgs(repository, pull), `the ci runs of ${pull.branch}`) || "[]").filter(
    (run) => run.createdAt >= pull.createdAt && (pull.closedAt === undefined || run.createdAt <= pull.closedAt),
  )

export const filesArgs = (repository, number) => [
  "api",
  "--paginate",
  `repos/${repository}/pulls/${number}/files?per_page=100`,
  "--jq",
  ".[] | .filename, (.previous_filename // empty)",
]

export const failedJobsArgs = (repository, run) => [
  "api",
  run.attempt === undefined
    ? `repos/${repository}/actions/runs/${run.id}/jobs?per_page=100`
    : `repos/${repository}/actions/runs/${run.id}/attempts/${run.attempt}/jobs?per_page=100`,
  "--jq",
  '[.jobs[] | select(.conclusion == "failure" and .name != "ci") | {id, name}]',
]

const escapes = "--allow-escape-sequences"

export const logArgs = (repository, job, flag = true) => [
  "api",
  `repos/${repository}/actions/jobs/${job.id}/logs`,
  ...(flag ? [escapes] : []),
]

export const warmLogs = async ({ gh, repository, jobs }) => {
  await gh.warm(jobs.map((job) => logArgs(repository, job)))
  const old = jobs.filter((job) => gh(logArgs(repository, job)).stderr.includes(`unknown flag: ${escapes}`))
  await gh.warm(old.map((job) => logArgs(repository, job, false)))
}

export const mainArgs = (repository) => [
  "api",
  `repos/${repository}/actions/workflows/ci.yml/runs?branch=main&event=push&status=completed&per_page=1`,
  "--jq",
  runFields,
]

export const runState = (run) => {
  if (run.status !== "completed") return run.status === "in_progress" ? "running" : "queued"
  if (run.conclusion === "success") return "green"
  if (redConclusions.has(run.conclusion)) return "red"
  return run.conclusion ?? "unknown"
}

const seconds = (from, to) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000))

export const runSummary = (run, repository, now) => {
  const state = runState(run)
  const end = state === "running" || state === "queued" ? now : run.updatedAt
  return {
    id: run.id,
    url: `https://github.com/${repository}/actions/runs/${run.id}`,
    head: run.head,
    attempt: run.attempt,
    state,
    seconds: seconds(run.startedAt ?? run.createdAt, end),
  }
}

const errorOf = (text) => (metricNoise.test(text) ? "" : text.replace(/^##\[error\]/, ""))
const errorLike = /error|fatal|out of memory|exceeded|failed|refused|cannot|missing/i

const jobFailures = (job) => {
  const tests = [...failedTests(job.log, { evidence: true }), ...failedScripts(job.log), ...unfetchedTools(job.log)]
  if (tests.length > 0)
    return tests.map((test) => ({
      file: test.file,
      name: test.state === undefined ? test.name : `${test.name} (${test.state})`,
      ...(test.line === undefined ? {} : { line: test.line }),
      error: errorOf(test.error),
      ...(test.evidence === undefined || test.evidence.length === 0 ? {} : { evidence: test.evidence }),
    }))
  const causes = failedCauses(job.log)
    .map((cause) => ({ step: cause.step, lines: cause.lines.map(errorOf).filter(Boolean) }))
    .filter((cause) => cause.lines.length > 0)
  if (causes.length > 0)
    return causes.map((cause) => ({
      step: cause.step,
      error: cause.lines.find((line) => errorLike.test(line)) ?? cause.lines[0],
    }))
  const annotated = githubErrors(job.log)
  if (annotated.length > 0) return annotated.slice(0, 1).map((each) => ({ step: each.step, error: each.error }))
  const steps = failedSteps(job.log)
  if (steps.length > 0) return steps.map((step) => ({ step, error: "" }))
  return [{ error: job.log === "" ? "the job log could not be read" : "the log names no failed test or step" }]
}

export const failuresOf = (jobs) => {
  const merged = new Map()
  for (const job of jobs)
    for (const failure of jobFailures(job)) {
      const key = JSON.stringify([failure.file, failure.step, failure.name, failure.line, failure.error])
      const held = merged.get(key)
      if (held === undefined) merged.set(key, { jobs: [job.name], ...failure })
      else held.jobs.push(job.name)
    }
  return [...merged.values()]
}

const keyOf = (failure) => `${failure.file ?? failure.step ?? failure.error} › ${failure.name ?? ""}`

export const judgeFailures = ({ failures, files, mainKeys }) => {
  const reaches = jobsReachedBy(files)
  return failures.map((failure) => {
    const owned = failure.file === undefined || files === undefined ? undefined : ownedFailure(failure, files)
    const reached =
      files === undefined
        ? "unknown: the changed files could not be read"
        : owned !== undefined
          ? `yes: this change edits ${owned}, which the test runs`
          : failure.jobs.some(reaches)
            ? `maybe: the change map says this change can affect ${failure.jobs.find(reaches)}`
            : "no: neither the test's imports nor the change map reach it"
    return { ...failure, reached, onMain: mainKeys?.has(keyOf(failure)) }
  })
}

export const mainState = ({ gh, repository }) => {
  const [run] = JSON.parse(read(gh, mainArgs(repository), "the newest ci run on main") || "[]")
  if (run === undefined) return { keys: undefined }
  if (runState(run) !== "red") return { run, keys: new Set() }
  const { jobs } = failedJobLogs({ repository, run, gh })
  return { run, keys: new Set(failuresOf(jobs).map(keyOf)) }
}

export const warmable = (gh, ask) => {
  const held = new Map()
  const sync = (args) => {
    const key = JSON.stringify(args)
    if (!held.has(key)) held.set(key, gh(args))
    return held.get(key)
  }
  sync.warm = async (list) => {
    const answers = await Promise.all(list.map((args) => ask(args)))
    list.forEach((args, at) => held.set(JSON.stringify(args), answers[at]))
  }
  return sync
}

export const freshRunOf = ({ gh, repository, number, head, jobs, files }) => {
  const judged = outsideTheDiff({ jobs, files })
  if (!judged.outside) return { take: false, why: judged.why }
  const state = freshRunState({ gh, repository, number, head })
  if (state === undefined) return { take: false, why: "the pull request's comments could not be read" }
  return state.used
    ? { take: false, why: `the one fresh run for head ${head.slice(0, 7)} is used` }
    : { take: true, why: "every failed test is outside this change and the head has its one fresh run left" }
}
