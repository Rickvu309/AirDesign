import { confirmFreshRaces, failedTwice, freshRunVerdict, takeFreshRun } from "../fresh-run/fresh-run.mjs"
import { failedJobLogs } from "../shared/job-logs.mjs"
import { ciFailureLines } from "./land-report.mjs"
import { mainGreenComment, mainRedLine, mainsFault } from "../fresh-run/main-red.mjs"
import { queueLine, readPull, requiredState } from "../land-pull/land-pull.mjs"
import { forceTheGap } from "../fresh-run/race-issue.mjs"
import { afterMergeLine } from "../where/errors.mjs"

const runsOf = ({ gh, repository, branch }) => {
  const fields =
    "[.workflow_runs[] | {id, event, branch: .head_branch, head: .head_sha, attempt: .run_attempt, conclusion, createdAt: .created_at}]"
  const answer = gh([
    "api",
    `repos/${repository}/actions/workflows/ci.yml/runs?event=pull_request&per_page=20&branch=${encodeURIComponent(branch)}`,
    "--jq",
    fields,
  ])
  return answer.status === 0 ? JSON.parse(answer.stdout || "[]") : []
}

const hasFailedJob = ({ gh, repository, run }) => {
  const answer = gh([
    "api",
    `repos/${repository}/actions/runs/${run.id}/jobs?per_page=100`,
    "--jq",
    '[.jobs[] | select(.conclusion == "failure") | {id, name}]',
  ])
  return answer.status === 0 && JSON.parse(answer.stdout || "[]").length > 0
}

export const failedRunFor = ({ gh, repository, branch, head }) =>
  runsOf({ gh, repository, branch }).find(
    (run) =>
      run.head === head &&
      (run.conclusion === "failure" || (run.conclusion === null && hasFailedJob({ gh, repository, run }))),
  )

const requiredLine = ({ passed, running, failed }) => {
  if (passed.length + running.length + failed.length === 0)
    return "GitHub names no required check on main, so land merges nothing on this"
  if (failed.length > 0) return `required checks failed: ${failed.join(", ")}`
  if (running.length > 0)
    return `required checks are running: ${running.join(", ")}${passed.length > 0 ? ` (${passed.length} passed: ${passed.join(", ")})` : ""}`
  return `required checks passed (${passed.join(", ")})`
}

const advisoryLine = ({ running, failed }) => {
  const unfinished = [...running.map((name) => `${name} still running`), ...failed.map((name) => `${name} failed`)]
  return unfinished.length === 0 ? "" : `; not required, blocks nothing: ${unfinished.sort().join(", ")}`
}

const summary = (pull) => `${requiredLine(pull.required)}${advisoryLine(pull.advisory)}`

const minutes = (milliseconds) => Math.round(milliseconds / 60000)

export const followPull = async ({
  number,
  branch,
  repository,
  read,
  gh,
  git,
  sleep,
  now,
  say,
  interval = 30000,
  limitMs = 4 * 60 * 60 * 1000,
  merge,
  onMerged,
  env = process.env,
}) => {
  const started = now()
  let confirmedHead
  let lastLine
  let lastQueue
  const speak = (line) => {
    const text = `follow: ${line}`
    if (text === lastLine) return
    lastLine = text
    say(text)
  }
  const sayQueue = (line) => {
    const text = `follow: ${line}`
    if (text === lastQueue) return
    lastQueue = text
    say(text)
  }
  const failedRun = (pull) => {
    const run = failedRunFor({ gh, repository, branch, head: pull.head })
    if (run === undefined) {
      say(`follow: no failed ci run was found for pull request ${number}. Look at: gh pr checks ${number}`)
      return undefined
    }
    const read = failedJobLogs({ repository, run, gh })
    return { run, jobs: read.jobs, read }
  }
  const report = (failure) => {
    if (failure !== undefined)
      for (const line of ciFailureLines({ repository, run: failure.run, gh, git, read: failure.read })) say(line)
    return failure
  }
  const mainsTurn = async (pull, failure) => {
    if (failure === undefined) return "no"
    const verdict = await mainsFault({
      gh,
      repository,
      run: failure.run,
      jobs: failure.jobs,
      say,
      sleep,
      now,
      interval: interval * 2,
      limitMs,
    })
    if (!verdict.mains) return "no"
    if (verdict.healer === undefined) return "stop"
    const fault = await takeFreshRun({
      gh,
      read,
      repository,
      number,
      run: failure.run,
      head: pull.head,
      sleep,
      now,
      interval,
      comment: mainGreenComment({ repository, run: failure.run, head: pull.head, ...verdict }),
    })
    if (fault === undefined) return "continue"
    say(`follow: the run on the green main did not start: ${fault}`)
    return "stop"
  }
  const freshRun = async (pull, failure) => {
    if (failure === undefined) return false
    const verdict = freshRunVerdict({ gh, repository, number, head: pull.head, jobs: failure.jobs })
    if (!verdict.take) {
      const again =
        verdict.after !== undefined && failure.run.id !== verdict.after
          ? failedTwice({ gh, repository, after: verdict.after, jobs: failure.jobs })
          : []
      if (again.length > 0)
        say(
          `follow: ${again.length} ${again.length === 1 ? "test" : "tests"} failed twice on this head ${pull.head.slice(0, 7)}, in the first run and the fresh run, so this change most likely causes ${again.length === 1 ? "it" : "them"}. No race is recorded. Fix: ${again.map((test) => `${test.file}: ${test.name}`).join("; ")}`,
        )
      else say(`follow: no fresh run: ${verdict.why}.${verdict.owned ? ` ${forceTheGap}` : ""}`)
      return false
    }
    say(
      `follow: ci failed in tests this pull request does not edit. Taking the one fresh run for head ${pull.head.slice(0, 7)}.`,
    )
    const fault = await takeFreshRun({
      gh,
      read,
      repository,
      number,
      run: failure.run,
      head: pull.head,
      tests: verdict.tests,
      sleep,
      now,
      interval,
    })
    if (fault !== undefined) say(`follow: the fresh run did not start: ${fault}`)
    return fault === undefined
  }
  const red = mainRedLine({ gh, repository })
  if (red !== undefined) say(`follow: ${red}`)
  for (;;) {
    const pull = readPull({ read, repository, number })
    if (pull.merged) {
      speak(`merged. pull request ${number} is on main.`)
      const errors = afterMergeLine(env, pull.mergeCommit)
      if (errors !== undefined) say(`follow: ${errors}`)
      onMerged?.(pull.head)
      return 0
    }
    if (pull.state === "CLOSED") {
      say(`follow: pull request ${number} was closed without merging.`)
      return 1
    }
    speak(`${summary(pull)}; ${queueLine(pull)}`)
    if (pull.armed) {
      sayQueue(queueLine(pull))
      const disarmed = gh(["pr", "merge", String(number), "--disable-auto"])
      if (disarmed.status !== 0) {
        say(
          `follow: auto-merge could not be switched off: ${`${disarmed.stdout}${disarmed.stderr}`.trim()}. Switch it off: gh pr merge ${number} --disable-auto, then pnpm land --watch`,
        )
        return 1
      }
      await sleep(interval / 6)
      continue
    }
    if (pull.mergeable === "CONFLICTING") {
      say(
        `follow: pull request ${number} conflicts with main. Rebase now: git fetch origin main && git rebase origin/main && pnpm land`,
      )
      return 1
    }
    if (pull.required.failed.length > 0) {
      const failure = failedRun(pull)
      const turn = await mainsTurn(pull, failure)
      if (turn === "continue") continue
      if (turn === "stop") return 1
      if (await freshRun(pull, report(failure))) continue
      return 1
    }
    const green = requiredState(pull) === "green"
    if (green && confirmedHead !== pull.head) {
      confirmedHead = pull.head
      const recorded = confirmFreshRaces({
        gh,
        repository,
        number,
        head: pull.head,
        runs: () => runsOf({ gh, repository, branch }),
      })
      if (recorded.why !== undefined) {
        say(`follow: could not record the race: ${recorded.why}.`)
        return 1
      }
      for (const url of recorded.urls ?? []) say(`follow: the race is recorded in ${url}.`)
    }
    if (green) {
      const code = await merge(pull)
      if (code === 0) onMerged?.(pull.head)
      return code
    }
    if (now() - started >= limitMs) {
      say(
        `follow: pull request ${number} is not merged after ${minutes(now() - started)} minutes (${queueLine(pull)}).`,
      )
      return 1
    }
    await sleep(interval)
  }
}
