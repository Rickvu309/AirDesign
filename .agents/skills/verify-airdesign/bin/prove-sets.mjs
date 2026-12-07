import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { listenForInterrupt } from "./interruptions.mjs"
import { load } from "./load.mjs"
import { baseTree, installIn } from "./proof.mjs"
import { processGroup, withinTimeout } from "./prove-exec.mjs"
import { batchSize, capSeconds, listCommand, reachedTests, shown } from "./prove-reached.mjs"
import {
  lastJson,
  notStarted,
  readBundle,
  readJourney,
  readStale,
  says,
  readVitest,
  tail,
  why,
} from "./prove-readers.mjs"

const here = ".agents/skills/verify-airdesign/bin"
const cli = `node ${here}/verify-airdesign.mjs`
const vitest = "node_modules/vitest/vitest.mjs"
const journey = "block-round-trip"

const touchesCommand = (base) => ["pnpm", ["--silent", "exec", "ts-packwerk", "touches", "--base", base]]

const touches = async (ctx) => {
  const { loadWorkspace } = await import("ts-packwerk")
  const known = new Set((await loadWorkspace(ctx.repo)).packs.map(({ name }) => name))
  const unknown = ctx.packs.filter((name) => !known.has(name))
  if (unknown.length > 0) return { status: "FAIL", evidence: `--packs names no pack: ${unknown.join(", ")}` }
  const [command, args] = touchesCommand(ctx.base)
  const ran = await ctx.exec([command, [...args, "--json"]])
  const json = ran.output.slice(ran.output.indexOf("{"))
  if (ran.status !== 0 || !json.startsWith("{")) return { status: "NOT RUN", evidence: `touches: ${tail(ran.output)}` }
  const { packs, outside } = JSON.parse(json)
  const named = new Set(ctx.packs)
  const files = packs.flatMap(({ public: open, private: closed }) => [...open, ...closed])
  if (outside.length > 0) return { status: "FAIL", evidence: `in no pack: ${outside.join(", ")}` }
  const extra = packs.filter(({ pack }) => !named.has(pack))
  if (extra.length > 0)
    return {
      status: "FAIL",
      evidence: `outside --packs: ${extra.map(({ pack, public: open, private: closed }) => `${pack} (${[...open, ...closed][0]})`).join(", ")}`,
    }
  return {
    status: "PASS",
    evidence: `${String(files.length)} files in ${packs.map(({ pack }) => pack).join(", ") || "no pack"}`,
  }
}

const redTest = async (ctx) => {
  const [file, name] = ctx.redTest.split("::")
  const report = path.join(ctx.scratch, "red.json")
  const args = ["run", file, "-t", name, "--reporter=json", `--outputFile.json=${report}`]
  const counts = () => {
    const read = existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : {}
    rmSync(report, { force: true })
    return { passed: read.numPassedTests ?? 0, failed: read.numFailedTests ?? 0 }
  }
  await ctx.exec(["node", [vitest, ...args]])
  const head = counts()
  if (head.failed > 0 || head.passed === 0)
    return { status: "FAIL", evidence: `at head ${String(head.passed)} passed, ${String(head.failed)} failed` }
  const commit = ctx.git(["rev-parse", "--verify", `${ctx.base}^{commit}`])
  const carry = [{ file, added: false, bytes: readFileSync(path.join(ctx.repo, file)) }]
  const dir = baseTree(ctx.repo, commit, carry, path.join(ctx.scratch, "trees"))
  try {
    installIn(dir)
    await ctx.exec(["node", [vitest, ...args]], { cwd: dir })
    const base = counts()
    if (base.failed === 0)
      return {
        status: "FAIL",
        evidence: `not red at ${commit.slice(0, 8)} with the head's ${file}: ${String(base.passed)} passed, 0 failed`,
      }
    return {
      status: "PASS",
      evidence: `red at ${commit.slice(0, 8)} with the head's test file (${String(base.failed)} failed), green at head (${String(head.passed)} passed)`,
    }
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: ctx.repo, stdio: "ignore" })
  }
}

const models = async (ctx) => {
  const { readFacts } = await import("./prove.mjs")
  const { proofPlan } = await import("./prove-plan.mjs")
  const step = proofPlan(await readFacts(ctx.repo, ctx.base)).steps.find(({ kind }) => kind === "model-check")
  if (step === undefined) return { status: "NOT RUN", evidence: "no TLA+ model covers the changed files" }
  const tlc = await ctx.exec(["node", ["scripts/check-specs.mjs", ...step.topics]])
  if (tlc.status !== 0) return { status: "FAIL", evidence: `TLC ${step.topics.join(", ")}: ${tail(tlc.output)}` }
  if (step.replays.length === 0)
    return { status: "FAIL", evidence: `TLC passed ${step.topics.join(", ")}, but no replay runs it` }
  const read = readVitest(await ctx.exec(["node", [vitest, "run", ...step.replays]]))
  return { ...read, evidence: `${step.topics.join(", ")}: TLC passed, replays ${read.evidence}` }
}

const live = async (ctx) => {
  const launched = await ctx.exec(["node", [`${here}/verify-airdesign.mjs`, "launch"]])
  const run = lastJson(launched.output)?.run
  if (launched.status !== 0 || run === undefined)
    return { status: "NOT RUN", evidence: `launch failed: ${tail(launched.output)}` }
  try {
    return readJourney(await ctx.exec(["node", [`${here}/verify-airdesign.mjs`, "journey", run, journey]]))
  } finally {
    await ctx.exec(["node", [`${here}/verify-airdesign.mjs`, "stop", run]], { keep: true })
  }
}

const command = (argv, read) => ({
  run: async (ctx) => {
    const ran = await ctx.exec(argv(ctx))
    return notStarted(ran) ? { status: "NOT RUN", evidence: `could not start: ${why(ran.output)}` } : read(ran)
  },
})

const short = (ctx) => ctx.base?.slice(0, 12) ?? "<base>"
const saved = ["sample", "full-1", "full-2", "full-3", "full-4"].map(
  (name) => `packages/taste/src/saved-decks/${name}.test.ts`,
)

const checks = {
  touches: {
    shows: (ctx) => `pnpm exec ts-packwerk touches --base ${short(ctx)}`,
    limit: 60,
    needs: "packs",
    run: touches,
  },
  boundaries: {
    shows: () => "pnpm check:boundaries",
    limit: 120,
    ...command(() => ["pnpm", ["check:boundaries"]], says(/verdict failingPairs ceiling \d+/)),
  },
  regen: {
    shows: () => "pnpm regen --check",
    limit: 120,
    ...command(() => ["pnpm", ["regen", "--check"]], says(/regen --check: \d+ fresh/)),
  },
  drawings: {
    shows: () => "node scripts/verdict-ceiling.mjs --report",
    limit: 240,
    standIn: "skiair check",
    misses: "slide starts and paint",
    ...command(() => ["node", ["scripts/verdict-ceiling.mjs", "--report"]], readStale),
  },
  reached: {
    shows: (ctx) =>
      `${shown(listCommand(short(ctx)))}, plus the tests that read a changed file, then ${String(batchSize)} at a time: node scripts/selected-unit-tests.mjs 2 <files> or node --test <files>, starting none after ${String(capSeconds)} s; when they would not finish in ${String(capSeconds)} s and --local is not given, the required CI checks on this exact HEAD instead`,
    limit: 600,
    run: reachedTests,
  },
  red: {
    shows: (ctx) =>
      `pnpm exec vitest run ${ctx.redTest?.replace("::", " -t '") ?? "<file> -t '<name>"}' at HEAD, then at <base> with the head's test file`,
    limit: 600,
    needs: "redTest",
    run: redTest,
  },
  models: {
    shows: () => "pnpm check:specs <reached topics> && pnpm exec vitest run <their replays>",
    limit: 300,
    run: models,
  },
  corpus: {
    shows: () => "pnpm exec vitest run packages/taste/src/saved-decks/{sample,full-{1..4}}.test.ts",
    limit: 480,
    ...command(() => ["node", [vitest, "run", ...saved]], readVitest),
  },
  storm: {
    shows: () => "pnpm storm",
    limit: 240,
    ...command(() => ["pnpm", ["storm"]], says(/storm: \d+ seeds .*: 0 broke a rule/)),
  },
  editCost: {
    shows: () => "pnpm exec vitest run packages/doom/src/edit-cost.test.ts apps/api/src/doom-edit-cost.test.ts",
    limit: 120,
    ...command(
      () => ["node", [vitest, "run", "packages/doom/src/edit-cost.test.ts", "apps/api/src/doom-edit-cost.test.ts"]],
      readVitest,
    ),
  },
  answerBytes: {
    shows: () => "pnpm exec vitest run packages/mcp/src/answer-bytes.test.ts",
    limit: 120,
    ...command(() => ["node", [vitest, "run", "packages/mcp/src/answer-bytes.test.ts"]], readVitest),
  },
  bundle: {
    shows: (ctx) => `node ${here}/deck-view-size.mjs --base ${short(ctx)}`,
    limit: 600,
    lane: "full",
    ...command((ctx) => ["node", [`${here}/deck-view-size.mjs`, "--base", ctx.base]], readBundle),
  },
  journey: {
    shows: () => `${cli} launch, then journey <run> ${journey}, then stop <run>`,
    limit: 900,
    live: true,
    lane: "full",
    run: live,
  },
  review: { shows: () => "a fresh agent's review", waitsFor: "a review, not a command" },
  trial: { shows: () => "trial on main and on the head", waitsFor: "the trial tool, not a command yet" },
}

export const boxes = [
  ["MOVE", "Shape", "touches only the named packs", "touches"],
  ["MOVE", "Shape", "pack boundaries", "boundaries"],
  ["MOVE", "Shape", "no generated file stale", "regen"],
  ["MOVE", "Look", "every drawing unchanged", "drawings"],
  ["MOVE", "Tests", "reached tests pass", "reached"],
  ["MOVE", "Perf", "deck view bundle grows 0.5% at most", "bundle"],
  ["MOVE", "Live", "place, recolour, prop, undo and redo, PDF", "journey"],
  ["STORE", "Tests", "reached tests pass", "reached"],
  ["STORE", "Perf", "MCP answer byte caps", "answerBytes"],
  ["STORE", "Perf", "Doom edit-cost guard", "editCost"],
  ["STORE", "Old decks", "saved deck corpus", "corpus"],
  ["STORE", "Old decks", "every drawing unchanged", "drawings"],
  ["STORE", "Models", "reached TLA+ models and replays", "models"],
  ["STORE", "Storm", "no lost edit", "storm"],
  ["STORE", "Tests", "named test red on base, green at head", "red"],
  ["TOOL", "Tests", "the tool's own tests with a fixture per command", "review"],
  ["TOOL", "Live", "reproduces a number counted another way on main", "review"],
  ["TOOL", "README", "a fresh agent works from the README alone", "review"],
  ["TOOL", "Break", "a second fresh agent fails to break it", "review"],
  ["TOOL", "Perf", "stated limit over three runs; ts-packwerk check under 2.2 s", "review"],
  ["POWER", "Tests", "contract and parity tests", "review"],
  ["POWER", "Live", "agent over MCP and Aira completes the scenario", "review"],
  ["POWER", "Trial", "turns, tokens and skiair judgement no worse", "trial"],
  ["POWER", "Perf", "first call under 1,000 tokens, answers under byte caps", "review"],
].map(([set, box, what, check]) => ({ set, box, what, check }))

export const setNames = [...new Set(boxes.map(({ set }) => set))]
export const commandSets = setNames.filter((set) =>
  boxes.filter((row) => row.set === set).some((row) => checks[row.check].waitsFor === undefined),
)

export function verdictOf(results) {
  const failed = results.filter(({ status }) => status === "FAIL")
  if (failed.length > 0) return { verdict: "FAIL", boxes: failed }
  const open = results.filter(({ status }) => status !== "PASS")
  if (open.length > 0) return { verdict: "NOT PROVEN", boxes: open }
  return { verdict: "PASS", boxes: [] }
}

export class UsageError extends Error {}

export function readSetArgs(args) {
  const flags = { live: false, json: false, failFast: false, list: false, local: false }
  const valued = { "--set": "set", "--packs": "packs", "--red-test": "redTest", "--base": "base" }
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at]
    if (word === "--live") flags.live = true
    else if (word === "--json") flags.json = true
    else if (word === "--fail-fast") flags.failFast = true
    else if (word === "--list") flags.list = true
    else if (word === "--local") flags.local = true
    else if (word in valued) {
      const value = args[at + 1]
      if (value === undefined || value.startsWith("--")) throw new UsageError(`${word} needs a value`)
      flags[valued[word]] = value
      at += 1
    } else throw new UsageError(`unknown flag ${word}`)
  }
  if (flags.list) return flags
  if (flags.set === undefined) throw new UsageError(`name a set: --set ${setNames.join("|")}`)
  flags.set = flags.set.toUpperCase()
  if (!setNames.includes(flags.set)) throw new UsageError(`no set ${flags.set}; the sets are ${setNames.join(", ")}`)
  if (!commandSets.includes(flags.set))
    throw new UsageError(`${flags.set}'s boxes are reviews and trials, not commands yet; prove --list shows them`)
  flags.packs = flags.packs?.split(",").filter(Boolean)
  for (const row of boxes.filter(({ set }) => set === flags.set)) {
    const needs = checks[row.check].needs
    if (needs === "packs" && (flags.packs ?? []).length === 0)
      throw new UsageError(`${flags.set} needs --packs a,b: the packs the unit names`)
    if (needs === "redTest" && !/^[^:]+::.+$/.test(flags.redTest ?? ""))
      throw new UsageError(`${flags.set} needs --red-test <file>::<test name>`)
  }
  return flags
}

export const rowsOf = (set) => boxes.filter((row) => row.set === set).map((row) => ({ ...row, ...checks[row.check] }))

export function listSets() {
  return setNames.flatMap((set) => [
    `${set}${commandSets.includes(set) ? "" : " (reviews and trials, not commands yet)"}`,
    ...rowsOf(set).map((row) => {
      const how = row.waitsFor ? `waits for ${row.waitsFor}` : `${row.shows({})} (timeout ${String(row.limit)} s)`
      return `  ${row.box.padEnd(9)} ${row.what}: ${how}${row.standIn ? ` [stand-in for ${row.standIn}${row.misses ? `; misses ${row.misses}` : ""}]` : ""}`
    }),
  ])
}

export async function runRow(row, ctx, group = processGroup(ctx.repo)) {
  if (row.waitsFor !== undefined) return { status: "NOT RUN", evidence: `waits for ${row.waitsFor}` }
  if (row.live && !ctx.live) return { status: "NOT RUN", evidence: "needs --live" }
  const work = Promise.resolve()
    .then(() => row.run({ ...ctx, exec: group.exec }))
    .catch((error) => ({
      status: "NOT RUN",
      evidence: `could not start: ${String(error.message ?? error).split("\n")[0]}`,
    }))
  return withinTimeout(group, row.limit, work)
}

export const nextCommand = (flags, verdict) => {
  const again = `pnpm prove --set ${flags.set}${flags.packs ? ` --packs ${flags.packs.join(",")}` : ""}${flags.redTest ? ` --red-test '${flags.redTest}'` : ""}${flags.base ? ` --base ${flags.base}` : ""}${flags.local ? " --local" : ""}`
  const live = flags.live ? `${again} --live` : again
  if (verdict.verdict === "PASS")
    return flags.live || !rowsOf(flags.set).some((row) => row.live) ? "pnpm land" : `${again} --live`
  const first = verdict.boxes[0]
  if (first.evidence === "needs --live") return `${again} --live`
  if (first.evidence.startsWith("waits for")) return `none: ${first.box} ${first.evidence}`
  if (first.evidence.startsWith("interrupted")) return live
  return first.rerun ?? first.command
}

export async function proveSetCommand(args, { repo, out = process.stdout, err = process.stderr }) {
  let flags
  try {
    flags = readSetArgs(args)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    err.write(`prove: ${error.message}\n`)
    return 2
  }
  if (flags.list) {
    out.write(`${listSets().join("\n")}\n`)
    return 0
  }
  const git = (gitArgs) =>
    execFileSync("git", gitArgs, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
  let base
  try {
    base = git(["rev-parse", "--verify", `${flags.base ?? git(["merge-base", "HEAD", "origin/main"])}^{commit}`])
  } catch {
    err.write(`prove: no commit ${flags.base ?? "merges HEAD with origin/main"}; pass --base <commit or branch>\n`)
    return 2
  }
  if (git(["status", "--porcelain"]) !== "") {
    err.write("prove: commit or remove your changes first; prove proves HEAD, and git status shows more\n")
    return 2
  }
  const scratch = path.join(os.homedir(), "tmp", "prove", `run-${String(process.pid)}`)
  mkdirSync(scratch, { recursive: true })
  const ctx = { ...flags, repo, base, git, scratch }
  const { takeMachineLock } = await import(pathToFileURL(path.join(repo, "scripts/machine-lock.mjs")).href)
  const say = (line) => (flags.json ? undefined : out.write(`${line}\n`))
  say(`prove ${flags.set}: HEAD ${git(["rev-parse", "--short", "HEAD"])} against ${base.slice(0, 8)}`)
  const results = []
  let interrupted
  let group
  const unlisten = listenForInterrupt((signal) => {
    interrupted = `interrupted by ${signal}`
    say(`prove: ${interrupted}; stopping what prove started`)
    if (group !== undefined) return group.stop(interrupted)
    rmSync(scratch, { recursive: true, force: true })
    process.exit(1)
  })
  try {
    for (const row of rowsOf(flags.set)) {
      if (interrupted !== undefined) break
      const shown = row.shows(ctx)
      const before = load()
      const started = Date.now()
      let release
      if (row.waitsFor === undefined && (!row.live || flags.live))
        release = await takeMachineLock({ job: `prove-${row.check}`, lane: row.lane ?? "small", say: () => {} })
      let done
      try {
        group = processGroup(repo)
        done = await runRow(row, ctx, group)
      } finally {
        group = undefined
        await release?.({ status: done?.status === "PASS" ? "passed" : "failed" })
      }
      const result = {
        box: row.box,
        what: row.what,
        status: done.status,
        evidence: done.evidence,
        command: shown,
        timeout: row.limit,
        ...(done.rerun ? { rerun: done.rerun } : {}),
        ...(row.standIn ? { standIn: row.standIn } : {}),
        seconds: Math.round((Date.now() - started) / 100) / 10,
        load: before.oneMinute,
      }
      results.push(result)
      say(
        `${result.status.padEnd(7)} ${row.box.padEnd(9)} ${row.what.padEnd(42)} ${String(result.seconds).padStart(6)} s  load ${String(before.oneMinute)}  ${result.evidence}${row.standIn ? `  [stand-in for ${row.standIn}${row.misses ? `; misses ${row.misses}` : ""}: ${shown}]` : ""}`,
      )
      if (flags.failFast && result.status === "FAIL") break
    }
  } finally {
    unlisten()
    rmSync(scratch, { recursive: true, force: true })
  }
  const skipped = rowsOf(flags.set).slice(results.length)
  const why = interrupted ?? "stopped by --fail-fast"
  for (const row of skipped) {
    results.push({ box: row.box, what: row.what, status: "NOT RUN", evidence: why, command: row.shows(ctx) })
    say(`NOT RUN ${row.box.padEnd(9)} ${row.what.padEnd(42)} ${why}`)
  }
  const verdict = verdictOf(results)
  const next = nextCommand(flags, verdict)
  const seconds = Math.round(results.reduce((sum, each) => sum + (each.seconds ?? 0), 0))
  if (flags.json)
    out.write(
      `${JSON.stringify({ set: flags.set, base, verdict: verdict.verdict, boxes: results, next, seconds, cores: load().cores })}\n`,
    )
  else {
    const named = verdict.boxes.map((each) => `${each.box} (${each.what})`).join(", ")
    say(`${verdict.verdict}${named ? `: ${named}` : ""} in ${String(seconds)} s on ${String(load().cores)} cores`)
    say(`next: ${next}`)
  }
  return verdict.verdict === "PASS" ? 0 : 1
}
