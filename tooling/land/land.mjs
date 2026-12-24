import { spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { checkSteps } from "../check/check-steps.mjs"
import { stampChecked, workingTree } from "../gate/checked.mjs"
import { readLocal, verdict } from "../bar/bar.mjs"
import { attributionLine } from "../gate/commit-authors.mjs"
import { filesWithMarkers, markerFault } from "../land-pull/conflict-markers.mjs"
import { barSigned, commentsArgs, commentsFrom, countersignFor, verifierSteps } from "../bar/countersign.mjs"
import { readWithRetry } from "../shared/github-read.mjs"
import { judgeCheck } from "./land-check.mjs"
import { followPull } from "../land-follow/land-follow.mjs"
import {
  behindMain,
  changedOnBranch,
  conflictsWithMain,
  currentBranch,
  dirtyFiles,
  runner,
  succeeds,
} from "../land-pull/land-git.mjs"
import { awaitChecks, readPull } from "../land-pull/land-pull.mjs"
import { statusLines } from "../land-follow/land-status.mjs"
import { mergesSince, rebuildBranch, rebuildLine } from "../land-pull/linear-branch.mjs"
import { takeMachineLock } from "../check/machine-lock.mjs"
import { inSmallLane, quietly } from "./before-push.mjs"
import { mergeAfterRecheck, premergeRecheck, scratchGate } from "../land-recheck/premerge-recheck.mjs"
import { recordRace } from "../fresh-run/race-issue.mjs"
import { migrationFault, recordFile } from "../land-pull/migration-numbers.mjs"
import { branchBodyFaults, leadFaults } from "../bar/pr-body.mjs"
import { baseFault } from "../land-pull/pull-base.mjs"
import { editLines, editPull, pullEdits } from "../land-pull/pull-edit.mjs"
import { restoredLimit, staleFault, staleFiles } from "../land-pull/stale-tree.mjs"
import { sweepPull } from "../worktrees/sweep.mjs"
import { titleAdvice, titleLimit, titleVerdict } from "../shared/title.mjs"
import { ownPulls, ownPullsArgs } from "../shared/own-pulls.mjs"

const valueFlags = ["--pr", "--head", "--title", "--body-file"]
const switchFlags = ["--status", "--watch", "--check", "--no-follow", "--help", "-h"]

export const usage = [
  "usage: pnpm land [--title <text> --body-file <path>] [--watch] [--no-follow] [--check]",
  "       pnpm land --watch [--pr <number> [--head <reviewed sha>]]",
  "       pnpm land --status [--pr <number>]",
  "       pnpm land --help",
]

const wordsOf = (argv) => {
  const switched = new Set()
  const values = new Map()
  const unknown = []
  for (let at = 0; at < argv.length; at += 1) {
    const word = argv[at]
    if (valueFlags.includes(word)) {
      if (!values.has(word)) values.set(word, argv[at + 1])
      at += 1
    } else if (switchFlags.includes(word)) switched.add(word)
    else unknown.push(word)
  }
  return { switched, values, unknown }
}

export const parseArgs = (argv) => {
  const { switched, values, unknown } = wordsOf(argv)
  const pr = values.get("--pr")
  return {
    help: switched.has("--help") || switched.has("-h"),
    unknown,
    status: switched.has("--status"),
    watch: switched.has("--watch"),
    checkOnly: switched.has("--check"),
    follow: !switched.has("--no-follow"),
    pr: pr === undefined ? undefined : Number(pr),
    head: values.get("--head"),
    title: values.get("--title"),
    bodyFile: values.get("--body-file"),
  }
}

const jsonAt = (git, revision) => {
  const shown = git(["show", `${revision}:${recordFile}`])
  return shown.status === 0 ? JSON.parse(shown.stdout) : undefined
}

const findPull = ({ gh, repository, branch, number }) => {
  if (number === undefined)
    return ownPulls(
      succeeds(gh(ownPullsArgs({ repository, branch, state: "open" })), "could not read the pull request"),
    )[0]
  const found = gh([
    "pr",
    "view",
    String(number),
    "--json",
    "number,baseRefName,url,headRefName,headRefOid,isCrossRepository",
  ])
  return JSON.parse(succeeds(found, "could not read the pull request"))
}

const short = (sha) => String(sha).slice(0, 7)

const reviewedHead = ({ pull, head, stop }) => {
  if (pull.isCrossRepository === false && head === undefined) return undefined
  if (head === undefined)
    stop(
      "head",
      `pull request ${pull.number} comes from a fork, so land merges it only at the head you reviewed. Read gh pr diff ${pull.number}, then run pnpm land --watch --pr ${pull.number} --head <the full SHA you reviewed>; its head is ${pull.headRefOid} now.`,
    )
  if (head !== pull.headRefOid)
    stop(
      "head",
      `pull request ${pull.number} is at ${short(pull.headRefOid)}, not the reviewed ${short(head)}. Review the new head, then run pnpm land --watch --pr ${pull.number} --head <its full SHA>.`,
    )
  return head
}

const atHead =
  ({ pinned, number, say, merge }) =>
  async (pull) => {
    const wrong = baseFault(number, pull.base)
    if (wrong !== undefined) {
      say(`follow: pull request ${number} did not merge: ${wrong}`)
      return 1
    }
    if (pinned === undefined || pull.head === pinned) return merge(pull)
    say(
      `follow: pull request ${number} did not merge: its head moved from the reviewed ${short(pinned)} to ${short(pull.head)}. Review the new head, then run pnpm land --watch --pr ${number} --head <its full SHA>.`,
    )
    return 1
  }

class Stop extends Error {}

const readBody = (readText, file, stop) => {
  if (file === undefined) return undefined
  try {
    return readText(file)
  } catch (error) {
    return stop("body", `the body file ${file} cannot be read: ${error.message}`)
  }
}

const readyStep = (number) =>
  `pnpm where --ready ${number}, which waits for every check on the head and prints READY or what failed`

const openAdvice = `Open one against main: pnpm land --title "..." --body-file <file>.`
const checkBeforeLanding = `Check the title and the body before landing: pnpm land --check --title "..." --body-file <file>.`

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

export const land = async (ctx) => {
  const { args, git, gh, say, sleep = pause, now = () => Date.now() } = ctx
  const readText = ctx.readText ?? ((file) => fs.readFileSync(file, "utf8"))
  if (args.help) {
    for (const each of usage) say(each)
    return 0
  }
  if (args.unknown.length > 0) {
    say(`STOPPED: ${args.unknown.join(", ")} ${args.unknown.length === 1 ? "is" : "are"} not a flag of pnpm land.`)
    for (const each of usage) say(each)
    return 1
  }
  if (args.watch && !args.follow) {
    say("STOPPED: --watch and --no-follow cannot be used together.")
    return 1
  }
  if (args.watch && args.pr !== undefined && (args.title !== undefined || args.bodyFile !== undefined)) {
    say(
      'STOPPED: --watch --pr follows that pull request. Set its title and body from its branch: pnpm land --title "..." --body-file <file> --watch.',
    )
    return 1
  }
  const line = (step, text) => say(`${step.padEnd(11)}${text}`)
  const stop = (step, why) => {
    const rest = step === "title" || step === "body" ? ` ${checkBeforeLanding}` : ""
    throw new Stop(`STOPPED at ${step}: ${why}${rest}`)
  }
  const read = ctx.read ?? readWithRetry({ run: (command) => succeeds(gh(command), `gh ${command[0]}`), say })
  const repository =
    ctx.repository ??
    succeeds(
      gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]),
      "could not name the repository",
    ).trim()
  const recheck = (asked) => ctx.recheck({ ...asked, repository })
  let mergedHead
  const followed = (number, branch, pinned) =>
    followPull({
      number,
      branch,
      repository,
      read,
      gh,
      git,
      sleep,
      now,
      say,
      interval: ctx.interval,
      limitMs: ctx.limitMs,
      merge: atHead({
        pinned,
        number,
        say,
        merge: mergeAfterRecheck({ recheck, git, gh, read, repository, number, say }),
      }),
      onMerged: (sha) => {
        mergedHead = sha
      },
    })
  const follow = async (number, branch, pinned) => {
    mergedHead = undefined
    const code = await followed(number, branch, pinned)
    if (code === 0)
      (ctx.sweepPull ?? sweepPull)({
        root: ctx.root,
        branch,
        number,
        head: mergedHead,
        here: ctx.here ?? process.cwd(),
        say,
      })
    return code
  }
  try {
    const setsCopy = args.title !== undefined || args.bodyFile !== undefined
    const followOnly = args.watch && !args.checkOnly && !setsCopy
    const byNumber = args.pr !== undefined && (args.status || followOnly)
    const ownBranch = byNumber ? undefined : currentBranch(git)
    succeeds(git(["fetch", "origin", "main"]), "could not fetch origin/main")
    if (args.status || followOnly) {
      const pull = findPull({ gh, repository, branch: ownBranch, number: args.pr })
      if (pull === undefined) stop("pull request", `${ownBranch} has no open pull request. ${openAdvice}`)
      const branch = ownBranch ?? pull.headRefName
      const state = readPull({ read, repository, number: pull.number })
      if (args.status) {
        succeeds(
          git(["fetch", "origin", `pull/${pull.number}/head`]),
          `could not fetch the head of pull request ${pull.number}`,
        )
        const ref = "FETCH_HEAD"
        for (const each of statusLines({ number: pull.number, branch, repository, pull: state, git, gh, ref }))
          line("status", each)
        return 0
      }
      return await follow(pull.number, branch, reviewedHead({ pull, head: args.head, stop }))
    }
    if (args.head !== undefined) stop("head", "--head pins the reviewed head of pnpm land --watch --pr <number>.")
    const branch = ownBranch
    if (branch === "main" || branch === "HEAD")
      stop("branch", `you are on ${branch}. Land from the branch of your pull request.`)
    line("branch", `${branch}`)
    const dirty = dirtyFiles(git)
    if (dirty.length > 0)
      stop(
        "working tree",
        `${dirty.length} files are not committed (${dirty.slice(0, 5).join(", ")}). Commit them, so the check judges what you push.`,
      )
    git(["fetch", "origin", branch])
    let pull = findPull({ gh, repository, branch })
    if (pull === undefined) {
      if (!args.checkOnly && (args.title === undefined || args.bodyFile === undefined))
        stop("pull request", `${branch} has no pull request. ${openAdvice}`)
      line("base", "no pull request yet; it will open against main")
    } else if (pull.baseRefName === "main") line("base", `pull request ${pull.number} targets main`)
    else line("base", `pull request ${pull.number} targets ${pull.baseRefName}; land moves it to main before the push`)
    const title = args.title ?? pull?.title
    if (title !== undefined) {
      const fault = titleVerdict(title)
      const named = args.title === undefined ? `the title of pull request ${pull.number}` : "--title"
      const retitle = args.title === undefined ? ` Retitle it: pnpm land --title "...".` : ""
      if (fault !== undefined) stop("title", `${named} is ${fault}. ${titleAdvice}${retitle}`)
      line("title", `${[...title].length} characters, within the limit of ${titleLimit}`)
    }
    if (mergesSince(git).length === 0) line("linear", "no merge commit since origin/main")
    else {
      const rebuilt = rebuildBranch(git, { message: title })
      if (!rebuilt.ok) stop("linear", rebuilt.why)
      line("linear", rebuildLine(rebuilt))
    }
    const bodyFromFile = readBody(readText, args.bodyFile, stop)
    const body = bodyFromFile ?? pull?.body
    const attribution = body === undefined ? undefined : attributionLine(body)
    if (attribution !== undefined)
      stop(
        "body",
        bodyFromFile === undefined
          ? `the body of pull request ${pull.number} has the attribution line "${attribution}". Delete that line: write the body to a file without it and run pnpm land --body-file <file>.`
          : `${args.bodyFile} has the attribution line "${attribution}". Delete that line, then run pnpm land again.`,
      )
    const bodyFaults =
      body === undefined
        ? []
        : [
            ...branchBodyFaults({ body, git, repository }),
            ...(bodyFromFile === undefined ? [] : leadFaults(body, { changedFiles: changedOnBranch(git), repository })),
          ]
    if (bodyFaults.length > 0) stop("body", `${bodyFaults.join(" ")} Fix the body, then run pnpm land again.`)
    if (body === undefined)
      line("body", "not judged here: pass --body-file, or the bar check judges it on the pull request")
    const conflicts = conflictsWithMain(git)
    if (conflicts.length > 0) {
      stop(
        "conflicts",
        `this branch conflicts with origin/main in ${conflicts.join(", ")}. Rebase now, before the check: git rebase origin/main, resolve, then run pnpm land again.`,
      )
    }
    line("conflicts", `none; ${behindMain(git)} commits behind origin/main`)
    const stale = staleFault(staleFiles(git))
    if (stale !== undefined) stop("restored-files", stale)
    line("restored-files", `none; fewer than ${restoredLimit} files put back to content main replaced`)
    const numbers = migrationFault({ base: jsonAt(git, "origin/main"), head: jsonAt(git, "HEAD") })
    if (numbers !== undefined) stop("migrations", numbers)
    line("migrations", "no migration number is taken on origin/main")
    const early = markerFault(filesWithMarkers(git))
    if (early !== undefined) stop("markers", early)
    line("markers", "no conflict marker in the commit")
    const beforePush = checkSteps
      .beforePush(changedOnBranch(git))
      .map((step) => ctx.beforePush(step, (text) => line(step[0], text)).then((ran) => ({ step, ran })))
    line("gate", "running pnpm gate: the cheap checks, then the build and the tests this diff reaches")
    const commit = succeeds(git(["rev-parse", "HEAD"]), "could not read HEAD").trim()
    const tree = ctx.tree()
    const verdict = await judgeCheck({
      ...(await ctx.check()),
      rerun: ctx.rerun,
      changed: changedOnBranch(git),
      record: ({ test, excerpt }) =>
        recordRace({
          gh,
          git,
          repository,
          test,
          excerpt,
          commit,
          seen: `in pnpm gate on branch ${branch} and passed when pnpm land ran its file alone`,
        }),
      say: (text) => line("gate", text),
    })
    if (!verdict.passed) stop("gate", verdict.how)
    ctx.stamp(tree)
    line("gate", `${verdict.how}; the commit is stamped for the push guard, and ci runs every step of pnpm check`)
    for (const { step, ran } of await Promise.all(beforePush)) {
      const command = [step[1], ...step[2]].join(" ")
      const said = ran.output.trim()
      if (ran.status !== 0)
        stop(
          step[0],
          `${said}\n${command} exited ${ran.status} before the push, and ci runs it too. Run ${command} alone: it prints the same lines. Fix each finding it names, or, when it failed to run at all, the cause it prints; then run pnpm land again.`,
        )
      line(step[0], `${command}: ${said.split("\n").at(-1)}`)
    }
    if (args.checkOnly) return 0
    const late = markerFault(filesWithMarkers(git))
    if (late !== undefined) stop("markers", late)
    const fields = pull === undefined ? {} : pullEdits({ pull, title: args.title, body: bodyFromFile })
    if (Object.keys(fields).length > 0) {
      editPull({ gh, repository, number: pull.number, fields })
      for (const each of editLines(pull.number, fields)) line("edited", each)
      pull = { ...pull, baseRefName: fields.base ?? pull.baseRefName }
    }
    const pushed = git(["push", "--force-with-lease", "--set-upstream", "origin", branch])
    if (pushed.status !== 0) stop("push", `git push refused: ${(pushed.stderr || pushed.stdout).trim()}`)
    line("push", `${branch} pushed with a lease`)
    if (pull === undefined) {
      succeeds(
        gh(["pr", "create", "--base", "main", "--head", branch, "--title", args.title, "--body-file", args.bodyFile]),
        "could not open the pull request",
      )
      pull = findPull({ gh, repository, branch })
      if (pull === undefined) stop("pull request", "gh opened a pull request but could not read it back")
    }
    const wrong = baseFault(pull.number, pull.baseRefName)
    if (wrong !== undefined) stop("base", wrong)
    line("opened", `pull request ${pull.number}: ${pull.url}`)
    const ready = await awaitChecks({
      read,
      repository,
      number: pull.number,
      sleep,
      now,
      say: (text) => line("queue", text),
      follow: args.follow,
      intervalMs: ctx.checksIntervalMs,
      limitMs: ctx.checksLimitMs,
    })
    if (!ready.ok) stop("queue", ready.message)
    if (args.follow)
      line(
        "queue",
        "main has no merge queue: once ci passes, land rechecks this head against the newest main and merges only that head",
      )
    const signed = ctx.countersign?.({ number: pull.number, repository })
    if (signed?.line !== undefined) line("bar", signed.line)
    if (signed !== undefined && !signed.pass) {
      for (const each of verifierSteps(pull.number)) line("next", each)
      if (!args.follow) line("next", readyStep(pull.number))
      return 0
    }
    if (args.follow) return await follow(pull.number, branch)
    line("next", readyStep(pull.number))
    return 0
  } catch (error) {
    if (error instanceof Stop) {
      say(error.message)
      return 1
    }
    say(`STOPPED: ${error.message}`)
    return 1
  }
}

const tee = (command, argv, env, cwd) =>
  new Promise((resolve) => {
    const child = spawn(command, argv, { cwd, env })
    let output = ""
    const take = (stream, sink) =>
      stream.on("data", (chunk) => {
        output += chunk
        sink.write(chunk)
      })
    take(child.stdout, process.stdout)
    take(child.stderr, process.stderr)
    child.on("error", (error) => resolve({ status: 1, output: `${output}${error.message}\n` }))
    child.on("close", (status) => resolve({ status: status ?? 1, output }))
  })

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), "..", "..")
  const say = (text) => console.log(text)
  const git = runner("git", root)
  const gh = runner("gh", root)
  const code = await land({
    args: parseArgs(process.argv.slice(2)),
    root,
    here: process.cwd(),
    git,
    gh,
    check: () => tee(process.execPath, ["tooling/gate/gate.mjs"], process.env, root),
    beforePush: (step, said) =>
      inSmallLane(step, { run: (command, argv) => quietly(command, argv, process.env, root), say: said }),
    rerun: async (file) => {
      const release = await takeMachineLock({ job: "rerun", lane: "small", say: console.error })
      const tree = workingTree(root)
      let status = "exited"
      try {
        const [command, args, env] = checkSteps.aloneCommand(file)
        const ran = await tee(command, args, { ...process.env, ...env }, root)
        status = ran.status === 0 ? "passed" : "failed"
        return ran
      } finally {
        await release({ status, file, tree })
      }
    },
    tree: () => workingTree(root),
    stamp: (tree) => stampChecked(root, tree),
    recheck: ({ head, number, repository }) =>
      premergeRecheck({ git, gh, repository, head, number, gate: scratchGate({ git }) }),
    countersign: ({ number, repository }) => {
      const read = readLocal(root)
      if (read.why !== undefined) return undefined
      const { lowers } = verdict(read)
      const head = succeeds(git(["rev-parse", "HEAD"]), "could not read HEAD").trim()
      const comments = lowers
        ? commentsFrom(succeeds(gh(["api", ...commentsArgs(repository, number)]), "could not read the comments"))
        : []
      return barSigned({ lowers, head, countersign: countersignFor(comments, head) })
    },
    say,
  })
  process.exit(code)
}
