import { readJobLog } from "../shared/job-logs.mjs"
import { failuresOf, findPull, SetupError } from "./remote.mjs"
import { softTitles } from "../ci/part-report.mjs"
import { ownRunsOn, untrustedCi } from "../shared/own-runs.mjs"

const fine = new Set(["SUCCESS", "SKIPPED", "NEUTRAL"])
const unsettled = new Set(["PENDING", "EXPECTED"])

export const readyArgs = (repository, number) => [
  "pr",
  "view",
  String(number),
  "--repo",
  repository,
  "--json",
  "number,state,mergeable,headRefOid,statusCheckRollup",
]

const startedAt = (check) => check.startedAt || "9999"

export const latestChecks = (rollup) => {
  const latest = new Map()
  for (const check of rollup) {
    const key = `${check.workflowName ?? ""}\t${check.name ?? check.context}`
    const held = latest.get(key)
    if (held === undefined || startedAt(check) >= startedAt(held)) latest.set(key, check)
  }
  return [...latest.values()].map((check) =>
    check.__typename === "StatusContext"
      ? { name: check.context, done: !unsettled.has(check.state), conclusion: check.state, url: check.targetUrl }
      : {
          name: check.name,
          workflow: check.workflowName,
          done: check.status === "COMPLETED",
          conclusion: check.conclusion,
          url: check.detailsUrl,
          job: /\/job\/(\d+)/.exec(check.detailsUrl ?? "")?.[1],
        },
  )
}

const family = (name) => name.replace(/ ?\d+\/\d+\)$/, ")").replace(/ \(\)$/, "")

const reasonFor = (expected, name) => expected.get(name) ?? expected.get(family(name))

export const readiness = ({ number, state, mergeable, head, checks, expected }) => {
  if (state === "MERGED") return { exit: 1, line: `NOT READY ${number} ${head}: merged already, nothing to hand in` }
  if (state === "CLOSED") return { exit: 1, line: `NOT READY ${number} ${head}: closed without merging` }
  if (mergeable === "CONFLICTING")
    return {
      exit: 1,
      line: `NOT READY ${number} ${head}: it conflicts with main, and GitHub starts no ci run on a conflicting head. Rebase onto origin/main and push`,
    }
  if (checks.length === 0) return { waiting: "no check has started" }
  const running = checks.filter((check) => !check.done)
  if (running.length > 0)
    return {
      waiting: `${running.length} ${running.length === 1 ? "check" : "checks"} (${running
        .slice(0, 3)
        .map((check) => check.name)
        .join(", ")}${running.length > 3 ? ", ..." : ""})`,
    }
  const red = checks.filter((check) => !fine.has(check.conclusion))
  const untested = !checks.some((check) => check.workflow === "ci" && check.name === "ci")
  const noCi = { waiting: "ci, which has not started on this head," }
  if (red.length === 0) return untested ? noCi : { exit: 0, line: `READY ${number} ${head}` }
  const follows = (check) =>
    check.name === "ci" && reasonFor(expected, "ci") === undefined && red.some((other) => other.name !== "ci")
  const unexpected = red.filter((check) => reasonFor(expected, check.name) === undefined && !follows(check))
  if (unexpected.length === 0 && untested) return noCi
  if (unexpected.length === 0)
    return {
      exit: 0,
      line: `READY-EXCEPT ${number} ${head} ${red.map((check) => check.name).join(", ")}`,
      notes: red.map((check) =>
        follows(check)
          ? "  ci is red because the expected checks are"
          : `  expected red ${check.name}: ${reasonFor(expected, check.name)}`,
      ),
    }
  return { exit: 1, line: `NOT READY ${number} ${head}`, red: unexpected }
}

const placeOf = (failure) =>
  failure.file === undefined
    ? failure.step
    : `${failure.file}${failure.line === undefined ? "" : `:${failure.line}`}${failure.name === undefined ? "" : ` › ${failure.name}`}`

export const redLines = ({ red, repository, gh }) =>
  red.flatMap((check) => {
    const conclusion = (check.conclusion ?? "").toLowerCase()
    if (check.job === undefined) return [`  ${check.name}: ${conclusion}, ${check.url ?? "no link"}`]
    const read = readJobLog({ repository, job: { id: check.job }, gh })
    if (read.log === undefined) return [`  ${check.name}: ${conclusion}. ${read.warning} Open ${check.url}`]
    const [first] = failuresOf([{ name: check.name, log: read.log }])
    if (first.file === undefined && first.step === undefined) return [`  ${check.name}: ${conclusion}, ${first.error}`]
    return [
      `  ${check.name}: ${conclusion}, open ${placeOf(first)}`,
      ...(first.error === "" ? [] : [`    ${first.error}`]),
    ]
  })

const answerOf = (answer) => (answer.status === 0 ? JSON.parse(answer.stdout || "[]") : [])

export const softFailures = ({ gh, repository, head }) => {
  const annotated = answerOf(
    gh([
      "api",
      `repos/${repository}/commits/${head}/check-runs?per_page=100`,
      "--jq",
      '[.check_runs[] | select(.conclusion == "success" and .output.annotations_count > 0) | {id, url: .html_url}]',
    ]),
  )
  const found = new Map()
  for (const run of annotated) {
    const titles = answerOf(
      gh([
        "api",
        `repos/${repository}/check-runs/${run.id}/annotations`,
        "--jq",
        '[.[] | select(.annotation_level == "failure") | .title]',
      ]),
    )
    for (const title of titles)
      if (softTitles.includes(title) && !found.has(title))
        found.set(title, { name: title, done: true, conclusion: "FAILURE", url: run.url })
  }
  return [...found.values()]
}

const trustedCi = ({ gh, repository, number, head, checks, said }) => {
  if (said.exit !== 0) return said
  const ci = checks.find((check) => check.workflow === "ci" && check.name === "ci")
  if (ci === undefined || !fine.has(ci.conclusion)) return said
  const own = ownRunsOn({ gh, repository, head })
  if (own.why !== undefined) return { exit: 1, line: `NOT READY ${number} ${head}: ${own.why}` }
  if (own.runs[0]?.conclusion === "success") return said
  return { exit: 1, line: `NOT READY ${number} ${head}: ${untrustedCi(head, own.runs[0])}` }
}

const readPull = (gh, repository, number) => {
  const answer = gh(readyArgs(repository, number))
  if (answer.status !== 0)
    throw new SetupError(`could not read pull request ${number}: ${(answer.stderr || answer.stdout).trim()}`)
  const raw = JSON.parse(answer.stdout)
  return {
    number: raw.number,
    state: raw.state,
    mergeable: raw.mergeable,
    head: raw.headRefOid,
    checks: latestChecks(raw.statusCheckRollup ?? []),
  }
}

export const ready = async ({ args, gh, repository, branch, say, now, sleep }) => {
  const number = args.number ?? findPull({ gh, repository, branch })?.number
  if (number === undefined) {
    say(
      `NOT READY: ${branch ?? "this checkout"} has no pull request. Open one: pnpm land --title "..." --body-file <file> --no-follow`,
    )
    return 1
  }
  const until = Date.parse(now()) + args.timeout * 1000
  let gap = 10000
  let first
  for (;;) {
    const pull = readPull(gh, repository, number)
    first ??= pull.head
    if (pull.head !== first) {
      say(
        `head moved from ${first.slice(0, 10)} to ${pull.head.slice(0, 10)} while waiting; now waiting on the new head`,
      )
      first = pull.head
    }
    let said = readiness({ ...pull, expected: args.expectRed })
    if (said.waiting === undefined) {
      const soft = softFailures({ gh, repository, head: pull.head })
      if (soft.length > 0) said = readiness({ ...pull, checks: [...pull.checks, ...soft], expected: args.expectRed })
      said = trustedCi({ gh, repository, number, head: pull.head, checks: pull.checks, said })
      say(said.line)
      for (const note of said.notes ?? []) say(note)
      if (said.red !== undefined) for (const line of redLines({ red: said.red, repository, gh })) say(line)
      return said.exit
    }
    if (Date.parse(now()) >= until) {
      say(
        `WAITING ${number} ${pull.head}: ${said.waiting} still running after ${args.timeout} s. Run again: pnpm where --ready ${number}`,
      )
      return 2
    }
    await sleep(Math.max(10, Math.min(gap, until - Date.parse(now()))))
    gap = Math.min(60000, gap * 1.5)
  }
}
