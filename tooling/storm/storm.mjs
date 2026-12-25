import { createHash, randomInt } from "node:crypto"
import fs from "node:fs"
import { registerHooks } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { shrink } from "./shrink.mjs"

const root = path.resolve(import.meta.dirname, "../..")

export const fixedSeedsFile = "tooling/storm/pr-seeds.json"

export const fixedSeeds = JSON.parse(fs.readFileSync(path.join(root, fixedSeedsFile), "utf8"))

export const mixes = ["blocks", "plain", "values", "together"]

export const defaultOut = path.join(os.homedir(), ".cache", "airdesign", "storm")

export class UsageError extends Error {}

const faultsFile = "tests/storm/faults.json"

const usage = `pnpm storm                  run the fixed seeds in ${fixedSeedsFile} (${String(fixedSeeds.blocks.length)} blocks, ${String(fixedSeeds.plain.length)} plain, ${String(fixedSeeds.values.length)} values) and replay every trace in ${faultsFile}, as ci and the gate do
pnpm storm --minutes <n>    hunt: run seeds of each mix for n minutes, a fraction allowed, from a random seed it prints
pnpm storm --seeds <n>      hunt: run n seeds of each mix from a random seed it prints
pnpm storm --from <seed>    with --minutes or --seeds, start at this seed instead
pnpm storm --mix <mix>      run only blocks (blocks, styles and agent calls beside plain edits), plain (plain edits only) or values (blocks with an agent that sets and clears the deck's own values) seeds
pnpm storm --seed <n>       replay one seed, of the blocks mix unless --mix says otherwise
pnpm storm --replay <file>  replay a saved trace
pnpm storm --fault <id>     replay the trace of one entry in ${faultsFile}
pnpm storm --trace          with --seed, --replay or --fault, print every event
pnpm storm --out <dir>      save failures here instead of ${defaultOut}
pnpm storm --json           the same answer as one JSON document

Run a hunt on a change to edit order, undo, redraw, two tabs or offline. It shrinks the first failing seed of each rule and saves it in --out. Fix the fault, or, when the fault is already on origin/main (check with pnpm storm --seed <n> there), track it: add an entry to "tracked" in ${faultsFile} named for what a person sees, with the rule, kind, field and step that pnpm storm --replay <saved file> --json prints, and the saved file's mix, steps, actors and draws.`

const minutes = (flag, value) => {
  if (value === undefined || !/^\d+(?:\.\d+)?$/.test(value) || Number(value) === 0)
    throw new UsageError(`${flag} takes a number of minutes above 0`)
  return Number(value)
}

const whole = (flag, value) => {
  if (value === undefined || !/^\d+$/.test(value)) throw new UsageError(`${flag} takes a whole number`)
  return Number(value)
}

const mixOf = (value) => {
  if (!mixes.includes(value)) throw new UsageError(`--mix takes ${mixes.join(" or ")}`)
  return value
}

export function parseArguments(argv) {
  const parsed = { json: false, trace: false, out: defaultOut }
  for (let at = 0; at < argv.length; at += 1) {
    const flag = argv[at]
    const value = () => {
      at += 1
      return argv[at]
    }
    if (flag === "--json") parsed.json = true
    else if (flag === "--trace") parsed.trace = true
    else if (flag === "--help") parsed.help = true
    else if (flag === "--seeds") parsed.seeds = whole(flag, value())
    else if (flag === "--minutes") parsed.minutes = minutes(flag, value())
    else if (flag === "--from") parsed.from = whole(flag, value())
    else if (flag === "--seed") parsed.seed = whole(flag, value())
    else if (flag === "--mix") parsed.mix = mixOf(value())
    else if (flag === "--out") parsed.out = value() ?? ""
    else if (flag === "--fault") {
      parsed.fault = value()
      if (parsed.fault === undefined) throw new UsageError("--fault takes an entry id")
    } else if (flag === "--replay") {
      parsed.replay = value()
      if (parsed.replay === undefined) throw new UsageError("--replay takes a file")
    } else throw new UsageError(`${flag} is not a storm option`)
  }
  const modes = ["seed", "replay", "fault", "seeds", "minutes"].filter((mode) => parsed[mode] !== undefined)
  if (modes.length > 1 && !(modes.length === 2 && modes.includes("seeds") && modes.includes("minutes")))
    throw new UsageError(`--${modes[0]} and --${modes[1]} cannot be used together`)
  const replaying = parsed.seed !== undefined || parsed.replay !== undefined || parsed.fault !== undefined
  if (parsed.from !== undefined && parsed.seeds === undefined && parsed.minutes === undefined)
    throw new UsageError("--from starts a hunt, so it needs --minutes or --seeds")
  if (parsed.mix !== undefined && (parsed.replay !== undefined || parsed.fault !== undefined))
    throw new UsageError("a saved trace names its own mix")
  if (parsed.trace && !replaying) throw new UsageError("--trace needs --seed, --replay or --fault")
  if (parsed.out === "") throw new UsageError("--out takes a folder")
  if (parsed.seeds === 0) throw new UsageError("--seeds must be at least 1")
  return parsed
}

export const traceHash = (trace) => createHash("sha256").update(trace.join("\n")).digest("hex").slice(0, 12)

export function readReplay(file) {
  let raw
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"))
  } catch (error) {
    throw new UsageError(`${file} could not be read as JSON: ${error.message}`)
  }
  const saved = Array.isArray(raw) ? { draws: raw } : raw
  if (!Array.isArray(saved?.draws) || !saved.draws.every((value) => Number.isSafeInteger(value) && value >= 0))
    throw new UsageError(`${file} holds no list of draws`)
  return saved
}

async function loadStorm() {
  await import("../../apps/api/src/source-hooks.ts")
  const simulation = path.join(root, "tests", "storm") + path.sep
  registerHooks({
    load(url, context, next) {
      const file = url.startsWith("file:") ? fileURLToPath(url) : ""
      return file.startsWith(simulation) && file.endsWith(".ts")
        ? next(url, { ...context, format: "module-typescript" })
        : next(url, context)
    },
  })
  const { storm, actors, defaultSteps } = await import("../../tests/storm/storm.ts")
  const faults = await import("../../tests/storm/faults.ts")
  return { storm, actors, defaultSteps, ...faults }
}

export const ruleOf = (finding) =>
  `${finding.kind === undefined ? finding.rule : `${finding.rule}/${finding.kind}`}${finding.field === undefined ? "" : ` on ${finding.field}`}`

const short = (text, length = 240) => (text.length > length ? `${text.slice(0, length)}…` : text)

function save(out, name, record) {
  fs.mkdirSync(out, { recursive: true })
  const file = path.join(out, `${name.replace(/[^\w.-]+/g, "-")}.json`)
  fs.writeFileSync(file, `${JSON.stringify(record, null, 1)}\n`)
  return file
}

const traceOf = (sim, saved, mix) => ({
  mix: saved?.mix ?? mix ?? "blocks",
  steps: saved?.steps ?? sim.defaultSteps,
  actors: saved?.actors ?? [...sim.actors],
})

async function replayOne(sim, options, source, saved, name) {
  const { mix, steps, actors } = traceOf(sim, saved, options.mix)
  const outcome = await sim.storm({ source, steps, actors, mix })
  const hash = traceHash(outcome.trace)
  const finding = outcome.finding
  const file = save(options.out, finding === undefined || !("seed" in source) ? name : `${finding.rule}-${name}`, {
    ...(finding === undefined
      ? {}
      : { rule: finding.rule, kind: finding.kind, field: finding.field, detail: finding.detail }),
    ...("seed" in source ? { seed: source.seed } : {}),
    mix,
    steps,
    actors,
    draws: outcome.draws,
    hash,
    trace: outcome.trace,
  })
  return { outcome, hash, finding, file }
}

const added = (total, counts) => {
  for (const [name, count] of Object.entries(counts)) total[name] = (total[name] ?? 0) + count
}

export const hunting = (options) => options.seeds !== undefined || options.minutes !== undefined

async function runSeeds(sim, options, clock, draw) {
  const hunt = hunting(options)
  const from = hunt ? (options.from ?? draw()) : undefined
  const mixesRun = options.mix === undefined ? mixes : [options.mix]
  const count = (mix) => (hunt ? (options.seeds ?? Number.POSITIVE_INFINITY) : fixedSeeds[mix].length)
  const seedAt = (mix, at) => (hunt ? (from + at) >>> 0 : fixedSeeds[mix][at])
  const deadline = options.minutes === undefined ? Number.POSITIVE_INFINITY : clock() + options.minutes * 60_000
  const started = clock()
  const failures = []
  const shrunk = new Map()
  const runs = Object.fromEntries(mixesRun.map((mix) => [mix, { seeds: 0, counts: {} }]))
  for (let at = 0; clock() < deadline; at += 1) {
    const due = mixesRun.filter((mix) => at < count(mix))
    if (due.length === 0) break
    for (const mix of due) {
      const seed = seedAt(mix, at)
      runs[mix].seeds += 1
      const outcome = await sim.storm({ source: { seed }, mix })
      added(runs[mix].counts, outcome.counts)
      const finding = outcome.finding
      if (finding === undefined) continue
      const rule = ruleOf(finding)
      const failure = { seed, mix, rule, step: finding.step, detail: finding.detail }
      const first = shrunk.get(rule)
      if (first !== undefined) {
        failures.push({ ...failure, sameAs: first })
        continue
      }
      shrunk.set(rule, seed)
      const actors = [...sim.actors]
      const small = await shrink({
        run: (candidate) =>
          sim.storm({
            source: { draws: candidate.draws },
            steps: candidate.steps,
            actors: candidate.actors,
            mix,
          }),
        failed: { draws: outcome.draws, steps: outcome.steps, actors, finding },
      })
      const final = await sim.storm({
        source: { draws: small.draws },
        steps: small.steps,
        actors: small.actors,
        mix,
      })
      const file = save(options.out, `${rule}-${mix}-seed-${String(seed)}`, {
        rule: finding.rule,
        kind: finding.kind,
        field: finding.field,
        detail: final.finding?.detail ?? small.finding.detail,
        seed,
        mix,
        steps: small.steps,
        actors: small.actors,
        draws: small.draws,
        hash: traceHash(final.trace),
        trace: final.trace,
      })
      failures.push({
        ...failure,
        shrunk: { draws: small.draws.length, steps: small.steps, actors: small.actors },
        file,
      })
    }
  }
  const traces = await replayTraces(sim)
  const seconds = (clock() - started) / 1000
  const seeds = Object.values(runs).reduce((sum, run) => sum + run.seeds, 0)
  return {
    traces,
    ...(from === undefined ? {} : { from }),
    seeds,
    runs,
    seconds,
    msPerSeed: (seconds * 1000) / Math.max(1, seeds),
    failures,
  }
}

const replayed = (sim, trace) =>
  sim.storm({ source: { draws: trace.draws }, steps: trace.steps, actors: trace.actors, mix: trace.mix })

export async function replayTraces(sim) {
  const broken = []
  for (const entry of sim.trackedFaults) {
    const outcome = await replayed(sim, entry.trace)
    if (outcome.finding === undefined) broken.push({ id: entry.id, as: "fixed" })
    else if (!sim.sameFinding(entry, outcome.finding))
      broken.push({ id: entry.id, as: "other", wanted: sim.faultName(entry), finding: outcome.finding })
  }
  for (const entry of sim.fixedTraces) {
    const outcome = await replayed(sim, entry.trace)
    if (outcome.finding !== undefined) broken.push({ id: entry.id, as: "again", finding: outcome.finding })
  }
  return { replayed: sim.trackedFaults.length + sim.fixedTraces.length, broken }
}

export function traceLine(broken, { failing = false } = {}) {
  if (broken.as === "fixed" && failing)
    return `stopped ${broken.id}: its trace in ${faultsFile} no longer fails, but this run also broke a rule, and a new fault can move every path. Fix those first and run again before you touch the entry (pnpm storm --fault ${broken.id})`
  if (broken.as === "fixed")
    return `fixed ${broken.id}: its trace in ${faultsFile} no longer fails, so the fault looks fixed. Compare pnpm storm --fault ${broken.id} --trace here and on origin/main: a fix leaves the two the same until close to where origin/main fails, so move the entry from "tracked" to "fixed" with the same trace, and it stays as a passing test. If they part early, the path moved: shrink a new trace for the entry instead`
  if (broken.as === "other")
    return `changed ${broken.id}: its trace now breaks ${ruleOf(broken.finding)} at step ${String(broken.finding.step)} instead of ${broken.wanted}: ${short(broken.finding.detail)}. Your change may add a fault on this path; compare pnpm storm --fault ${broken.id} with origin/main before you touch the entry`
  return `back ${broken.id}: a trace whose fault was fixed fails again with ${ruleOf(broken.finding)} at step ${String(broken.finding.step)}: ${short(broken.finding.detail)} (pnpm storm --fault ${broken.id})`
}

export function failureLine(failure) {
  const mix = failure.mix === "blocks" ? "" : ` --mix ${failure.mix}`
  const again = `pnpm storm${mix} --seed ${String(failure.seed)}`
  const head = `fail ${failure.rule} ${failure.mix} seed ${String(failure.seed)} step ${String(failure.step)}: ${short(failure.detail)}`
  if (failure.sameAs !== undefined)
    return `${head} (not shrunk: the same fault as seed ${String(failure.sameAs)}; ${again})`
  const onMain = `  a seed can hit a fault already on main: ${again} in a checkout of origin/main checks it`
  return `${head}\n${onMain}\n  shrunk to ${String(failure.shrunk.draws)} draws over ${String(failure.shrunk.steps)} steps with ${failure.shrunk.actors.join(", ")}: pnpm storm --replay ${failure.file}, or the whole seed anywhere: ${again}`
}

const volumeLine = (mix, { seeds, counts }) => {
  const ops = Object.entries(counts)
    .filter(([name]) => name.startsWith("op-"))
    .toSorted(([one], [two]) => one.localeCompare(two))
    .map(([name, count]) => `${name.slice(3)} ${String(count)}`)
  const checks = Object.entries(counts)
    .filter(([name]) => name.startsWith("check-"))
    .toSorted(([one], [two]) => one.localeCompare(two))
    .map(([name, count]) => `${name.slice(6)} ${String(count)}`)
  return `volume ${mix} ${String(seeds)} seeds: ${ops.join(", ")}; checks ${checks.join(", ")}`
}

async function replayFault(sim, options) {
  const entry = [...sim.trackedFaults, ...sim.fixedTraces].find((each) => each.id === options.fault)
  if (entry === undefined)
    throw new UsageError(
      `${faultsFile} has no entry ${options.fault}; it holds ${[...sim.trackedFaults, ...sim.fixedTraces].map((each) => each.id).join(", ")}`,
    )
  return replayOne(sim, options, { draws: entry.trace.draws }, entry.trace, `fault-${entry.id}`)
}

export async function main(
  argv,
  {
    write = (text) => process.stdout.write(text),
    clock = () => performance.now(),
    draw = () => randomInt(2 ** 31),
  } = {},
) {
  let options
  try {
    options = parseArguments(argv)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    write(
      argv.includes("--json")
        ? `${JSON.stringify({ error: error.message })}\n`
        : `storm: ${error.message}. Run pnpm storm --help.\n`,
    )
    return 2
  }
  if (options.help) {
    write(`${usage}\n`)
    return 0
  }
  const say = (text, json) => write(options.json ? `${JSON.stringify(json)}\n` : `${text}\n`)
  try {
    const saved = options.replay === undefined ? undefined : readReplay(options.replay)
    const sim = await loadStorm()
    if (options.seed !== undefined || saved !== undefined || options.fault !== undefined) {
      const done =
        options.fault !== undefined
          ? await replayFault(sim, options)
          : await replayOne(
              sim,
              options,
              saved === undefined ? { seed: options.seed } : { draws: saved.draws },
              saved,
              options.seed === undefined
                ? `${path.basename(options.replay, ".json")}-replay`
                : `seed-${String(options.seed)}${options.mix === "plain" ? "-plain" : ""}`,
            )
      const where =
        options.fault !== undefined
          ? `fault ${options.fault}`
          : options.seed === undefined
            ? options.replay
            : `seed ${String(options.seed)}`
      const verdict =
        done.finding === undefined
          ? `clean ${where}: ${String(done.outcome.steps)} steps, trace ${done.hash}, saved ${done.file}`
          : `fail ${ruleOf(done.finding)} ${where} step ${String(done.finding.step)}: ${short(done.finding.detail)}\n  trace ${done.hash}, ${String(done.outcome.draws.length)} draws, saved ${done.file}`
      const text = verdict
      say(options.trace ? `${done.outcome.trace.join("\n")}\n${text}` : text, {
        ...(options.fault !== undefined
          ? { fault: options.fault }
          : options.seed === undefined
            ? { replay: options.replay }
            : { seed: options.seed }),
        hash: done.hash,
        steps: done.outcome.steps,
        draws: done.outcome.draws.length,
        file: done.file,
        ...(done.finding === undefined ? {} : { finding: done.finding }),
        ...(options.trace ? { trace: done.outcome.trace } : {}),
      })
      return done.finding === undefined ? 0 : 1
    }
    const result = await runSeeds(sim, options, clock, draw)
    const volumes = Object.entries(result.runs).map(([mix, run]) => volumeLine(mix, run))
    const summary = `storm: ${Object.entries(result.runs)
      .map(([mix, run]) => `${String(run.seeds)} ${mix}`)
      .join(
        " and ",
      )} seeds ${result.from === undefined ? `from ${fixedSeedsFile}` : `from ${String(result.from)} (hunt; pnpm storm --from ${String(result.from)} runs the same seeds)`}, and ${String(result.traces.replayed)} saved traces, in ${result.seconds.toFixed(1)} s: ${String(result.failures.length)} broke a rule, ${String(result.traces.broken.length)} traces changed`
    say(
      [
        ...result.failures.map(failureLine),
        ...result.traces.broken.map((broken) => traceLine(broken, { failing: result.failures.length > 0 })),
        ...volumes,
        summary,
      ].join("\n"),
      result,
    )
    return result.failures.length > 0 || result.traces.broken.length > 0 ? 1 : 0
  } catch (error) {
    if (!(error instanceof UsageError)) {
      say(`storm could not run: ${error.message}`, { error: error.message })
      return 2
    }
    say(`storm: ${error.message}. Run pnpm storm --help.`, { error: error.message })
    return 2
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = await main(process.argv.slice(2))
