import { execFileSync } from "node:child_process"
import { mkdirSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { listenForInterrupt } from "./interruptions.mjs"
import { load } from "./load.mjs"
import { redTest } from "./prove-red.mjs"
import { askedBoxes, visibleBoxes, visibleChecks } from "./prove-visible.mjs"
import { heldPull } from "../../../../tooling/where/held.mjs"
import { readStorm, trackedFaults } from "./prove-storm.mjs"
import { judgesBox } from "./prove-judges.mjs"
import { againFlags, editChecks, readEditFlags } from "./prove-edits-checks.mjs"
import { nextCommand, openPull, verdictOf } from "./prove-next.mjs"
import { touches } from "./prove-touches.mjs"
import { processGroup, withinTimeout } from "./prove-exec.mjs"
import { batchSize, capSeconds, chunks, listCommand, reachedTests, shown } from "./prove-reached.mjs"
import {
  lastJson,
  notStarted,
  readBundle,
  readJourney,
  readSame,
  says,
  readVitest,
  tail,
  why,
} from "./prove-readers.mjs"

const here = ".agents/skills/verify-airdesign/bin"
const cli = `node ${here}/verify-airdesign.mjs`
const vitest = "node_modules/vitest/vitest.mjs"
const journey = "block-round-trip"

const models = async (ctx) => {
  const { readFacts } = await import("./prove.mjs")
  const { proofPlan } = await import("./prove-plan.mjs")
  const step = proofPlan(await readFacts(ctx.repo, ctx.base)).steps.find(({ kind }) => kind === "model-check")
  if (step === undefined) return { status: "NOT RUN", evidence: "no TLA+ model covers the changed files" }
  const tlc = await ctx.exec(["node", ["tooling/specs/check-specs.mjs", ...step.topics]])
  if (tlc.status !== 0) return { status: "FAIL", evidence: `TLC ${step.topics.join(", ")}: ${tail(tlc.output)}` }
  if (step.replays.length === 0)
    return { status: "FAIL", evidence: `TLC passed ${step.topics.join(", ")}, but no replay runs it` }
  const read = await replayBatches(ctx, step.replays)
  return { ...read, evidence: `${step.topics.join(", ")}: TLC passed, replays ${read.evidence}` }
}

export const replayBatches = async (ctx, replays) => {
  const reads = []
  for (const batch of chunks(replays)) reads.push(readVitest(await ctx.exec(["node", [vitest, "run", ...batch]])))
  const batches = `${String(replays.length)} files in ${String(reads.length)} batch${reads.length === 1 ? "" : "es"} of ${String(batchSize)}`
  const worst = reads.find(({ status }) => status === "FAIL") ?? reads.find(({ status }) => status !== "PASS")
  if (worst !== undefined)
    return { status: worst.status, evidence: `${batches}: batch ${String(reads.indexOf(worst) + 1)} ${worst.evidence}` }
  return { status: "PASS", evidence: `${batches}: ${reads.map(({ evidence }) => evidence).join("; ")}` }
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
    return notStarted(ran) ? { status: "NOT RUN", evidence: `could not start: ${why(ran.output)}` } : read(ran, ctx)
  },
})

const short = (ctx) => ctx.base?.slice(0, 12) ?? "<base>"
const saved = ["sample", "full-1", "full-2", "full-3", "full-4"].map(
  (name) => `packages/taste/src/saved-decks/${name}.test.ts`,
)

const regenCheck = command(() => ["pnpm", ["regen", "--check"]], says(/regen --check: \d+ fresh/))
const regenOnce = (ctx) => {
  if (ctx.ran === undefined) return regenCheck.run(ctx)
  ctx.ran.regen ??= regenCheck.run(ctx)
  return ctx.ran.regen
}

const checks = {
  judges: {
    shows: (ctx) => `git diff <fork with ${short(ctx)}> HEAD, read against the code that judges`,
    limit: 60,
    run: judgesBox,
  },
  touches: {
    shows: (ctx) =>
      `pnpm exec ts-packwerk touches --base <fork with ${short(ctx)}>; a generated file outside --packs passes when regen --check is clean`,
    limit: 60,
    needs: "packs",
    run: (ctx) => touches({ ...ctx, regen: () => regenOnce(ctx) }),
  },
  boundaries: {
    shows: () => "pnpm check:boundaries",
    limit: 120,
    ...command(() => ["pnpm", ["check:boundaries"]], says(/verdict failingPairs ceiling \d+/)),
  },
  regen: {
    shows: () => "pnpm regen --check",
    limit: 120,
    run: regenOnce,
  },
  drawings: {
    shows: () => "pnpm skiair:all",
    limit: 240,
    misses: "paint in packages/render and font metrics in packages/fonts",
    ...command(() => ["pnpm", ["skiair:all"]], readSame),
  },
  reached: {
    shows: (ctx) =>
      `${shown(listCommand(short(ctx)))}, plus the tests that read a changed file, then ${String(batchSize)} at a time: node tooling/test-selection/selected-unit-tests.mjs 2 <files> or node --test <files>, starting none after ${String(capSeconds)} s; when they would not finish in ${String(capSeconds)} s and --local is not given, the required CI checks on this exact HEAD instead`,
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
    shows: () =>
      `pnpm check:specs <reached topics> && pnpm exec vitest run <their replays>, ${String(batchSize)} files at a time`,
    limit: 300,
    run: models,
  },
  corpus: {
    shows: () => "pnpm exec vitest run packages/taste/src/saved-decks/{sample,full-{1..4}}.test.ts",
    limit: 480,
    ...command(() => ["node", [vitest, "run", ...saved]], readVitest),
  },
  storm: {
    shows: () => "pnpm storm --json",
    limit: 240,
    ...command(
      () => ["pnpm", ["storm", "--json"]],
      (ran, ctx) => readStorm(ran, trackedFaults(ctx.repo)),
    ),
  },
  editCost: {
    shows: () => "pnpm exec vitest run packages/doom/src/tests/edit-cost.test.ts apps/api/src/doom-edit-cost.test.ts",
    limit: 120,
    ...command(
      () => [
        "node",
        [vitest, "run", "packages/doom/src/tests/edit-cost.test.ts", "apps/api/src/doom-edit-cost.test.ts"],
      ],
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
  ...editChecks(short),
  review: { shows: () => "a fresh agent's review", waitsFor: "a review, not a command" },
  trial: { shows: () => "trial on main and on the head", waitsFor: "the trial tool, not a command yet" },
  ...visibleChecks,
}

export const boxes = [
  ["MOVE", "Judge", "does not edit the code that judges it", "judges"],
  ["MOVE", "Shape", "no generated file stale", "regen"],
  ["MOVE", "Shape", "touches only the named packs", "touches"],
  ["MOVE", "Shape", "pack boundaries", "boundaries"],
  ["MOVE", "Look", "every drawing unchanged", "drawings"],
  ["MOVE", "Tests", "reached tests pass", "reached"],
  ["MOVE", "Perf", "deck view bundle grows 0.5% at most", "bundle"],
  ["MOVE", "Live", "place, recolour, prop, undo and redo, PDF", "journey"],
  ["STORE", "Judge", "does not edit the code that judges it", "judges"],
  ["STORE", "Tests", "reached tests pass", "reached"],
  ["STORE", "Perf", "MCP answer byte caps", "answerBytes"],
  ["STORE", "Perf", "Doom edit-cost guard", "editCost"],
  ["STORE", "Old decks", "saved deck corpus", "corpus"],
  ["STORE", "Old decks", "every drawing unchanged", "drawings"],
  ["STORE", "Models", "reached TLA+ models and replays", "models"],
  ["STORE", "Storm", "no lost edit", "storm"],
  ["STORE", "Tests", "named test red on base, green at head", "red"],
  ["EDITS", "Pairings", "old and new tabs and server end equal", "pairings"],
  ["EDITS", "Size", "1,000 and 4,950 layers, head beside main", "size"],
  ["EDITS", "Seeds", "no storm seed fails only on the head", "seeds"],
  ["EDITS", "Guards", "each new guard fails on the base", "guards"],
  ["TOOL", "Tests", "the tool's own tests with a fixture per command", "review"],
  ["TOOL", "Live", "reproduces a number counted another way on main", "review"],
  ["TOOL", "README", "a fresh agent works from the README alone", "review"],
  ["TOOL", "Break", "a second fresh agent fails to break it", "review"],
  ["TOOL", "Perf", "stated limit over three runs; ts-packwerk check under 2.2 s", "review"],
  ["POWER", "Tests", "contract and parity tests", "review"],
  ["POWER", "Live", "agent over MCP and Aira completes the scenario", "review"],
  ["POWER", "Trial", "turns, tokens and skiair judgement no worse", "trial"],
  ["POWER", "Perf", "first call under 1,000 tokens, answers under byte caps", "review"],
  ...visibleBoxes,
].map(([set, box, what, check]) => ({ set, box, what, check }))

export const setFor = {
  MOVE: "a change that only moves files with ts-packwerk move or split, or narrows a door",
  STORE: "a change to what a deck saves, edit order, undo, saving, two tabs or offline replay",
  EDITS: "a change to edit order, undo, saving, heal, two tabs or offline replay, run beside STORE",
  TOOL: "a change to a tool: prove, regen, where, ts-packwerk, skiair, storm or a check",
  POWER: "a change to what an agent can call over MCP or in Aira",
  VISIBLE: "a change a person sees: paint, a block, a part, a style or a view; needs --views",
}

export const setNames = [...new Set(boxes.map(({ set }) => set))]
export const commandSets = setNames.filter((set) =>
  boxes.filter((row) => row.set === set).some((row) => checks[row.check].waitsFor === undefined),
)

export class UsageError extends Error {}

export function readSetArgs(args) {
  const flags = { live: false, json: false, failFast: false, list: false, local: false }
  const valued = {
    "--set": "set",
    "--packs": "packs",
    "--red-test": "redTest",
    "--base": "base",
    "--head": "head",
    "--only": "only",
    "--scenario": "scenario",
    "--minutes": "minutes",
    "--count": "count",
    "--from": "from",
    "--against": "base",
    "--views": "views",
    "--style": "style",
    "--format": "format",
    "--view-timeout": "viewTimeout",
  }
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at]
    if (word === "--live") flags.live = true
    else if (word === "--json") flags.json = true
    else if (word === "--fail-fast") flags.failFast = true
    else if (word === "--list") flags.list = true
    else if (word === "--local") flags.local = true
    else if (word === "--seeds") flags.seeds = true
    else if (word === "--agents") flags.agents = true
    else if (word === "--same") flags.same = true
    else if (word in valued) {
      const value = args[at + 1]
      if (value === undefined || value.startsWith("--")) throw new UsageError(`${word} needs a value`)
      flags[valued[word]] = value
      at += 1
    } else throw new UsageError(`unknown flag ${word}`)
  }
  if (flags.list) return flags
  if (flags.format !== undefined && flags.views === undefined) throw new UsageError("--format needs --views")
  if (flags.format !== undefined && flags.style !== undefined)
    throw new UsageError("--format draws each page in its own look; leave out --style")
  if (flags.set === undefined && (flags.views || flags.agents || flags.same)) {
    flags.named = [flags.views && "views", flags.agents && "agents", flags.same && "same"].filter(Boolean)
    return flags
  }
  readEditFlags(flags, (message) => {
    throw new UsageError(message)
  })
  if (flags.set === undefined)
    throw new UsageError(`name a set: --set ${setNames.join("|")}; pnpm prove --list says which set a change needs`)
  flags.set = flags.set.toUpperCase()
  if (!setNames.includes(flags.set)) throw new UsageError(`no set ${flags.set}; the sets are ${setNames.join(", ")}`)
  if (!commandSets.includes(flags.set))
    throw new UsageError(`${flags.set}'s boxes are reviews and trials, not commands yet; prove --list shows them`)
  flags.packs = flags.packs?.split(",").filter(Boolean)
  const checksOf = boxes.filter(({ set }) => set === flags.set).map(({ check }) => check)
  if (flags.only !== undefined && !checksOf.includes(flags.only))
    throw new UsageError(`${flags.set} has no box ${flags.only}; its boxes are ${checksOf.join(", ")}`)
  for (const row of boxes.filter(({ set }) => set === flags.set)) {
    const needs = checks[row.check].needs
    if (needs === "packs" && (flags.packs ?? []).length === 0)
      throw new UsageError(`${flags.set} needs --packs a,b: the packs the unit names`)
    if (needs === "redTest" && !/^[^:]+::.+$/.test(flags.redTest ?? ""))
      throw new UsageError(`${flags.set} needs --red-test <file>::<test name>`)
    if (needs === "views" && flags.views === undefined)
      throw new UsageError(`${flags.set} needs --views <block, kit piece or script file>`)
  }
  return flags
}

export const rowsOf = (set, only) =>
  boxes
    .filter((row) => row.set === set && (only === undefined || row.check === only))
    .map((row) => ({ ...row, ...checks[row.check] }))

const askedRows = askedBoxes.map(([box, what, check]) => ({ box, what, check, ...checks[check] }))

export const rowsFor = (flags) =>
  flags.named
    ? [...rowsOf("VISIBLE"), ...askedRows].filter((row) => flags.named.includes(row.check))
    : rowsOf(flags.set, flags.only)

export const limitOf = (row, ctx) => (typeof row.limit === "function" ? row.limit(ctx) : row.limit)

const listed = (row) => {
  const how = row.waitsFor ? `waits for ${row.waitsFor}` : `${row.shows({})} (timeout ${String(limitOf(row, {}))} s)`
  return `  ${row.box.padEnd(9)} ${row.what}: ${how}${row.misses ? ` [misses ${row.misses}]` : ""}`
}

export function listSets() {
  const sets = setNames.flatMap((set) => [
    `${set}, for ${setFor[set]}${commandSets.includes(set) ? "" : " (reviews and trials, not commands yet)"}`,
    ...rowsOf(set).map(listed),
  ])
  return [...sets, "On its own, in no set:", ...askedRows.map(listed)]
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
  return withinTimeout(group, limitOf(row, ctx), work)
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
  let head
  try {
    head = git(["rev-parse", "--verify", `${flags.head ?? "HEAD"}^{commit}`])
    base = git(["rev-parse", "--verify", `${flags.base ?? git(["merge-base", head, "origin/main"])}^{commit}`])
  } catch {
    err.write(
      `prove: no commit ${flags.base ?? `merges ${flags.head ?? "HEAD"} with origin/main`}; pass --base <commit or branch>\n`,
    )
    return 2
  }
  if (flags.head === undefined && git(["status", "--porcelain"]) !== "") {
    err.write("prove: commit or remove your changes first; prove proves HEAD, and git status shows more\n")
    return 2
  }
  let pages
  if (flags.format !== undefined) {
    const { askedPages } = await import("./views-pages.mjs")
    pages = askedPages({ repo, format: flags.format, head, base })
    if (pages.problem !== undefined) {
      err.write(`prove: ${pages.problem}\n`)
      return 2
    }
  }
  const scratch = path.join(os.homedir(), "tmp", "prove", `run-${String(process.pid)}`)
  mkdirSync(scratch, { recursive: true })
  const ctx = {
    ...flags,
    repo,
    base,
    head,
    git,
    scratch,
    ran: {},
    cleanups: [],
    flagsAgain: againFlags(flags),
    headRef: flags.head,
    pages,
    say: (line) => say(line),
  }
  const cleanUp = () => {
    for (const each of ctx.cleanups.splice(0)) each()
    rmSync(scratch, { recursive: true, force: true })
  }
  const { takeMachineLock } = await import(pathToFileURL(path.join(repo, "tooling/check/machine-lock.mjs")).href)
  const say = (line) => (flags.json ? undefined : out.write(`${line}\n`))
  say(
    `prove ${flags.set ?? flags.named.join(" and ")}: ${flags.head === undefined ? "HEAD " : ""}${head.slice(0, 10)} against ${base.slice(0, 8)}`,
  )
  const results = []
  let interrupted
  let group
  const unlisten = listenForInterrupt((signal) => {
    interrupted = `interrupted by ${signal}`
    say(`prove: ${interrupted}; stopping what prove started`)
    if (group !== undefined) return group.stop(interrupted)
    cleanUp()
    process.exit(1)
  })
  try {
    for (const row of rowsFor(flags)) {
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
        timeout: limitOf(row, ctx),
        ...(done.rerun ? { rerun: done.rerun } : {}),
        seconds: Math.round((Date.now() - started) / 100) / 10,
        load: before.oneMinute,
      }
      results.push(result)
      say(
        `${result.status.padEnd(7)} ${row.box.padEnd(9)} ${row.what.padEnd(42)} ${String(result.seconds).padStart(6)} s  load ${String(before.oneMinute)}  ${result.evidence}${row.misses ? `  [misses ${row.misses}]` : ""}`,
      )
      if (flags.failFast && result.status === "FAIL") break
    }
  } finally {
    unlisten()
    cleanUp()
  }
  const skipped = rowsFor(flags).slice(results.length)
  const why = interrupted ?? "stopped by --fail-fast"
  for (const row of skipped) {
    results.push({ box: row.box, what: row.what, status: "NOT RUN", evidence: why, command: row.shows(ctx) })
    say(`NOT RUN ${row.box.padEnd(9)} ${row.what.padEnd(42)} ${why}`)
  }
  const verdict = verdictOf(results)
  const next = nextCommand(flags, verdict, verdict.verdict === "PASS" ? heldPull(openPull(repo)) : undefined)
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

export { nextCommand, verdictOf }
