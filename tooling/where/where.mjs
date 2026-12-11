import { execFile, spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { waitLimitMs } from "../worktrees/detach.mjs"
import { runner } from "../land-pull/land-git.mjs"
import { buildReport, inMotion, localMotion } from "./report.mjs"
import { ready } from "./ready.mjs"
import { repositoryOf, SetupError } from "./remote.mjs"
import { deploymentsOf, liveCommits, parseErrorsArgs, sentryReader, tokenVariable, whereErrors } from "./errors.mjs"

export const usage =
  "usage: pnpm where [<pull request number>] [--local] [--wait [--timeout <seconds>]] [--json]\n       pnpm where --ready [<pull request number>] [--expect-red <check>=<why>]... [--timeout <seconds>]\n       pnpm where errors --since <commit>"

export const parseArgs = (argv) => {
  const json = argv.includes("--json")
  const args = {
    wait: false,
    json: false,
    local: false,
    ready: false,
    expectRed: new Map(),
    timeout: waitLimitMs / 1000,
  }
  for (let at = 0; at < argv.length; at += 1) {
    const word = argv[at]
    if (word === "--wait") args.wait = true
    else if (word === "--json") args.json = true
    else if (word === "--local") args.local = true
    else if (word === "--ready") args.ready = true
    else if (word === "--expect-red") {
      const [name, ...why] = (argv[at + 1] ?? "").split("=")
      at += 1
      if (name === "" || why.join("=").trim() === "")
        return {
          fault: "--expect-red takes <check>=<why>, such as mutation=its survivors are listed in the body",
          json,
        }
      args.expectRed.set(name, why.join("=").trim())
    } else if (word === "--timeout") {
      args.timeout = Number(argv[at + 1])
      at += 1
      if (!(args.timeout > 0)) return { fault: "--timeout takes a number of seconds above 0", json }
    } else if (word === "--help" || word === "-h") return { help: true, json }
    else if (/^#?\d+$/.test(word) && args.number === undefined) args.number = Number(word.replace("#", ""))
    else return { fault: `${word} is not an argument of pnpm where`, json }
  }
  if (args.expectRed.size > 0 && !args.ready) return { fault: "--expect-red goes with --ready", json }
  if (args.ready && (args.wait || args.local || args.json))
    return {
      fault: "--ready waits by itself, reads GitHub and prints one line, so it takes no --wait, --local or --json",
      json,
    }
  return args
}

const span = (seconds) => {
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  return minutes < 60
    ? `${minutes}m${String(seconds % 60).padStart(2, "0")}s`
    : `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}m`
}

const ago = (at, now) => `${span(Math.round((Date.parse(now) - Date.parse(at)) / 1000))} ago`

const listed = (files, limit = 4) =>
  files.length <= limit ? files.join(", ") : `${files.slice(0, limit).join(", ")} and ${files.length - limit} more`

const jobLine = (job, now) => {
  if (job.kind === "detach") {
    if (job.state === "running")
      return `detached ${job.command} running for ${ago(job.started, now).replace(" ago", "")}`
    if (job.state === "died") return `detached ${job.command} died with no exit code. Log: ${job.log}`
    return `detached ${job.command} ended exit ${job.code} ${ago(job.ended, now)}${job.last ? `: ${job.last}` : ""}`
  }
  if (job.state === "waiting") return `pnpm ${job.kind} waiting, number ${job.place} in the ${job.lane} queue`
  return `pnpm ${job.kind}${job.args.length > 0 ? ` ${job.args.join(" ")}` : ""} running (pid ${job.pid})`
}

const localLines = (local, now) => {
  const mainLine =
    local.behind === undefined
      ? "no origin/main here. Run: git fetch origin main"
      : `${local.ahead} ahead, ${local.behind} behind origin/main${local.fetched ? ` (fetched ${ago(local.fetched, now)})` : ""}, ${local.conflicts.length === 0 ? "no conflicts" : `conflicts in ${listed(local.conflicts)}`}`
  const jobs = [...local.jobs, ...(local.detached === undefined ? [] : [local.detached])]
  return [
    local.branch === null
      ? `branch   none, HEAD is detached at ${local.head.slice(0, 8)} in ${local.root}`
      : `branch   ${local.branch} at ${local.head.slice(0, 8)} in ${local.root}`,
    `main     ${mainLine}`,
    `changed  ${local.changed.length === 0 ? "nothing against origin/main" : local.changed.map((group) => `${group.pack} (${group.files.length})`).join(", ")}`,
    `dirty    ${local.dirty.length === 0 ? "clean" : `${local.dirty.length} ${local.dirty.length === 1 ? "file" : "files"}: ${listed(local.dirty)}`}`,
    `jobs     ${jobs.length === 0 ? "none" : jobs.map((job) => jobLine(job, now)).join("; ")}`,
  ]
}

const jobsText = (jobs) =>
  jobs.length === 1 ? jobs[0] : `${jobs[0]} and ${jobs.length - 1} more ${jobs.length === 2 ? "job" : "jobs"}`

const shown = (failures) => {
  const groups = new Map()
  for (const failure of failures) {
    const key = JSON.stringify([failure.file, failure.error, failure.reached, failure.onMain, failure.jobs])
    groups.set(key, [...(groups.get(key) ?? []), failure])
  }
  return [...groups.values()]
    .map((group) =>
      group.length <= 2
        ? group
        : [{ ...group[0], name: `${group.length} tests, first: ${group[0].name}`, line: undefined }],
    )
    .flat()
}

const placeOf = (failure) =>
  failure.file === undefined
    ? (failure.step ?? "")
    : `${failure.file}${failure.line === undefined ? "" : `:${failure.line}`}`

const failureLines = (report) => [
  `  run ${report.run.url}${report.main === undefined ? "" : `; newest main run ${report.main.state} (${report.main.url})`}`,
  ...report.warnings.map((warning) => `  ${warning}`),
  ...shown(report.failures).flatMap((failure) => [
    `  ${jobsText(failure.jobs)}  ${placeOf(failure)}${failure.name === undefined ? "" : ` › ${failure.name}`}`,
    ...(failure.error === "" ? [] : [`    ${failure.error}`]),
    ...(failure.evidence ?? []).map((line) => `      ${line}`),
    `    reached: ${failure.reached}; on main: ${failure.onMain === undefined ? "unknown" : failure.onMain ? "fails there too" : "passes"}`,
  ]),
]

export const textOf = (report, now) => {
  const lines = report.local === undefined ? [] : localLines(report.local, now)
  const { pull, ci } = report
  if (pull === undefined && report.local !== undefined && report.local.branch !== null && report.offline !== true)
    lines.push("pull     none for this branch")
  if (pull !== undefined) {
    const match =
      report.local === undefined
        ? ""
        : pull.head === report.local.head
          ? ", head is this commit"
          : `, head ${pull.head.slice(0, 8)} is not this commit`
    lines.push(`pull     #${pull.number} ${pull.state.toLowerCase()}${match}: ${pull.title} (${pull.url})`)
    lines.push(
      ci === undefined
        ? "ci       no run on the head"
        : `ci       ${ci.state} for ${span(ci.seconds)}, attempt ${ci.attempt} (${ci.url})`,
    )
  }
  if (report.failures !== undefined) lines.push(...failureLines(report.failures))
  if (report.fresh !== undefined)
    lines.push(`  fresh run: ${report.fresh.take ? "allowed" : "no"}, ${report.fresh.why}`)
  if (report.lastRed !== undefined)
    lines.push(
      `last red ${report.lastRed.run.head.slice(0, 8)}, ${span(report.lastRed.run.seconds)}`,
      ...failureLines(report.lastRed),
    )
  if (report.waited !== undefined) lines.push(`waited   ${report.waited}`)
  lines.push(`next     ${report.next}`)
  return lines.join("\n")
}

const ghEnv = () => {
  const env = { ...process.env, NO_COLOR: "1", GH_PROMPT_DISABLED: "1" }
  for (const name of ["FORCE_COLOR", "CLICOLOR", "CLICOLOR_FORCE", "GH_FORCE_TTY"]) delete env[name]
  return env
}

const timedOut = (args, timeoutMs) => ({
  status: 1,
  stdout: "",
  stderr: `gh ${args[0]} timed out after ${timeoutMs / 1000} s`,
})

export const ghRunner = (timeoutMs) => (args) => {
  const done = spawnSync("gh", args, {
    encoding: "utf8",
    env: ghEnv(),
    timeout: timeoutMs,
    maxBuffer: 256 * 1024 * 1024,
  })
  if (done.error?.code === "ETIMEDOUT") return timedOut(args, timeoutMs)
  return { status: done.status ?? 1, stdout: done.stdout ?? "", stderr: done.stderr ?? String(done.error ?? "") }
}

export const ghAsker = (timeoutMs) => (args) =>
  new Promise((resolve) => {
    execFile(
      "gh",
      args,
      { encoding: "utf8", env: ghEnv(), timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error?.killed) resolve(timedOut(args, timeoutMs))
        else
          resolve({
            status: error ? (typeof error.code === "number" ? error.code : 1) : 0,
            stdout: stdout ?? "",
            stderr: stderr || (error ? String(error.message) : ""),
          })
      },
    )
  })

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const secondsSince = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 1000)

export const where = async ({
  args,
  git,
  gh,
  ask = async (words) => gh(words),
  root,
  say,
  now = () => new Date().toISOString(),
  sleep = pause,
  machine,
  detachFolder,
  proc,
}) => {
  const fault = (error) => {
    say(args.json ? JSON.stringify({ error, usage, exit: 2 }) : `${error}\n${usage}`)
    return 2
  }
  if (args.help) {
    say(args.json ? JSON.stringify({ usage, exit: 0 }) : usage)
    return 0
  }
  if (args.fault !== undefined) return fault(args.fault)
  if (args.local && args.number !== undefined)
    return fault("--local reads this worktree only, so it takes no pull request number")
  if (args.ready) {
    try {
      const origin = git(["remote", "get-url", "origin"])
      const repository = origin.status === 0 ? repositoryOf(origin.stdout) : undefined
      if (repository === undefined) return fault("origin is not a GitHub repository")
      const branch = args.number === undefined ? git(["rev-parse", "--abbrev-ref", "HEAD"]).stdout.trim() : undefined
      return await ready({ args, gh, repository, branch, say, now, sleep })
    } catch (error) {
      if (!(error instanceof SetupError)) throw error
      say(`where: ${error.message}`)
      return 2
    }
  }
  const build = (remote = !args.local) =>
    buildReport({ git, gh, ask, root, number: args.number, now, remote, machine, detachFolder, proc })
  const show = (report) => say(args.json ? JSON.stringify(report, null, 1) : textOf(report, now()))
  try {
    let report = await build()
    if (args.wait) {
      const started = now()
      const until = Date.parse(started) + args.timeout * 1000
      let gap = 10000
      for (;;) {
        const motion = inMotion(report, { started, now: now() })
        if (motion === undefined) {
          report = { ...report, waited: `${span(secondsSince(started, now()))} until nothing was in motion` }
          break
        }
        if (Date.parse(now()) >= until) {
          const next = "pnpm where --wait"
          say(
            args.json
              ? JSON.stringify({ waited: args.timeout, waitingFor: motion, next, exit: 2 })
              : `waited ${args.timeout} s and ${motion} is still in motion. Run: ${next}`,
          )
          return 2
        }
        const local = motion === localMotion
        await sleep(Math.max(10, Math.min(local ? 1000 : gap, until - Date.parse(now()))))
        if (!local) gap = Math.min(60000, gap * 1.5)
        const fresh = local ? { ...report, local: (await build(false)).local } : await build()
        report =
          local && !args.local && inMotion(fresh, { started, now: now() }) !== localMotion ? await build() : fresh
      }
    }
    show(report)
    return report.exit
  } catch (error) {
    if (!(error instanceof SetupError) && !/^could not /.test(error.message)) throw error
    say(args.json ? JSON.stringify({ error: error.message, exit: 2 }) : `where: ${error.message}`)
    return 2
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd()
  const git = runner("git", root)
  if (process.argv[2] === "errors") {
    const env = { ...process.env }
    delete process.env[tokenVariable]
    const code = await whereErrors({
      args: parseErrorsArgs(process.argv.slice(3)),
      env,
      git,
      reader: sentryReader,
      deployments: (commits, since) => deploymentsOf({ commits, since }),
      live: liveCommits,
      say: (text) => console.log(text),
    }).catch((error) => {
      console.log(
        `where errors: stopped on ${error instanceof Error ? error.name : "an error"} before it could tell. Run it again.`,
      )
      return 2
    })
    process.exit(code)
  }
  const args = parseArgs(process.argv.slice(2))
  const top = git(["rev-parse", "--show-toplevel"])
  if (top.status !== 0 && args.fault === undefined && !args.help) {
    const error = "not inside a git checkout. Run it from an AirDesign worktree."
    console.log(args.json ? JSON.stringify({ error, exit: 2 }) : `where: ${error}`)
    process.exit(2)
  }
  const code = await where({
    args,
    git: runner("git", top.stdout.trim()),
    gh: ghRunner(20000),
    ask: ghAsker(20000),
    root: top.stdout.trim(),
    say: (text) => console.log(text),
  })
  process.exit(code)
}
