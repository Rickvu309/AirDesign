import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import { registerHooks } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { commitVariable, propertySeed } from "../../scripts/property-seed.mjs"
import { shrink } from "./shrink.mjs"

const root = path.resolve(import.meta.dirname, "../..")

export const ciSeeds = 1600

export const defaultOut = path.join(os.homedir(), ".cache", "airdesign", "storm")

export class UsageError extends Error {}

const usage = `pnpm storm                  run ${String(ciSeeds)} seeds from the one this commit picks, as ci does
pnpm storm --seeds <n>      run n seeds
pnpm storm --minutes <n>    run seeds for n minutes, a fraction allowed
pnpm storm --from <seed>    start at this seed instead of the commit's
pnpm storm --seed <n>       replay one seed
pnpm storm --replay <file>  replay a saved list of draws
pnpm storm --trace          with --seed or --replay, print every event
pnpm storm --out <dir>      save failures here instead of ${defaultOut}
pnpm storm --json           the same answer as one JSON document`

const minutes = (flag, value) => {
  if (value === undefined || !/^\d+(?:\.\d+)?$/.test(value) || Number(value) === 0)
    throw new UsageError(`${flag} takes a number of minutes above 0`)
  return Number(value)
}

const whole = (flag, value) => {
  if (value === undefined || !/^\d+$/.test(value)) throw new UsageError(`${flag} takes a whole number`)
  return Number(value)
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
    else if (flag === "--out") parsed.out = value() ?? ""
    else if (flag === "--replay") {
      parsed.replay = value()
      if (parsed.replay === undefined) throw new UsageError("--replay takes a file")
    } else throw new UsageError(`${flag} is not a storm option`)
  }
  const modes = ["seed", "replay", "seeds", "minutes"].filter((mode) => parsed[mode] !== undefined)
  if (modes.length > 1 && !(modes.length === 2 && modes.includes("seeds") && modes.includes("minutes")))
    throw new UsageError(`--${modes[0]} and --${modes[1]} cannot be used together`)
  if (parsed.from !== undefined && (parsed.seed !== undefined || parsed.replay !== undefined))
    throw new UsageError("--from starts a run of seeds, not a replay")
  if (parsed.trace && parsed.seed === undefined && parsed.replay === undefined)
    throw new UsageError("--trace needs --seed or --replay")
  if (parsed.out === "") throw new UsageError("--out takes a folder")
  if (parsed.seeds === 0) throw new UsageError("--seeds must be at least 1")
  return parsed
}

export function commitOf(env, git = () => execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" })) {
  if (env[commitVariable]) return env[commitVariable]
  try {
    return git().trim()
  } catch {
    return ""
  }
}

export const firstSeed = (commit) =>
  commit === "" ? 1 : propertySeed({ commit, file: "tooling/storm/storm.mjs", test: "storm", index: 0 }) >>> 0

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
  return { storm, actors, defaultSteps }
}

const short = (text, length = 240) => (text.length > length ? `${text.slice(0, length)}…` : text)

function save(out, name, record) {
  fs.mkdirSync(out, { recursive: true })
  const file = path.join(out, `${name}.json`)
  fs.writeFileSync(file, `${JSON.stringify(record, null, 1)}\n`)
  return file
}

async function replayOne(sim, options, source, saved) {
  const steps = saved?.steps ?? sim.defaultSteps
  const actors = saved?.actors ?? [...sim.actors]
  const outcome = await sim.storm({ source, steps, actors })
  const hash = traceHash(outcome.trace)
  const finding = outcome.finding
  const name = "seed" in source ? `seed-${String(source.seed)}` : `${path.basename(options.replay, ".json")}-replay`
  const file = save(options.out, finding === undefined || !("seed" in source) ? name : `${finding.rule}-${name}`, {
    ...(finding === undefined ? {} : { rule: finding.rule, detail: finding.detail }),
    ...("seed" in source ? { seed: source.seed } : {}),
    steps,
    actors,
    draws: outcome.draws,
    hash,
    trace: outcome.trace,
  })
  return { outcome, hash, finding, file }
}

async function runSeeds(sim, options, env, clock) {
  const commit = commitOf(env)
  const from = options.from ?? firstSeed(commit)
  const count = options.seeds ?? (options.minutes === undefined ? ciSeeds : Number.POSITIVE_INFINITY)
  const deadline = options.minutes === undefined ? Number.POSITIVE_INFINITY : clock() + options.minutes * 60_000
  const started = clock()
  const failures = []
  const shrunkRules = new Map()
  let seeds = 0
  while (seeds < count && clock() < deadline) {
    const seed = (from + seeds) >>> 0
    seeds += 1
    const outcome = await sim.storm({ source: { seed } })
    const finding = outcome.finding
    if (finding === undefined) continue
    const failure = { seed, rule: finding.rule, step: finding.step, detail: finding.detail }
    const first = shrunkRules.get(finding.rule)
    if (first !== undefined) {
      failures.push({ ...failure, sameAs: first })
      continue
    }
    shrunkRules.set(finding.rule, seed)
    const actors = [...sim.actors]
    const small = await shrink({
      run: (candidate) =>
        sim.storm({ source: { draws: candidate.draws }, steps: candidate.steps, actors: candidate.actors }),
      failed: { draws: outcome.draws, steps: outcome.steps, actors, finding },
    })
    const final = await sim.storm({ source: { draws: small.draws }, steps: small.steps, actors: small.actors })
    const file = save(options.out, `${finding.rule}-seed-${String(seed)}`, {
      rule: finding.rule,
      detail: final.finding?.detail ?? small.finding.detail,
      seed,
      steps: small.steps,
      actors: small.actors,
      draws: small.draws,
      hash: traceHash(final.trace),
      trace: final.trace,
    })
    failures.push({ ...failure, shrunk: { draws: small.draws.length, steps: small.steps, actors: small.actors }, file })
  }
  const seconds = (clock() - started) / 1000
  return {
    commit,
    picked: options.from === undefined,
    from,
    seeds,
    seconds,
    msPerSeed: (seconds * 1000) / Math.max(1, seeds),
    failures,
  }
}

export function failureLine(failure) {
  const head = `fail ${failure.rule} seed ${String(failure.seed)} step ${String(failure.step)}: ${short(failure.detail)}`
  if (failure.sameAs !== undefined)
    return `${head} (not shrunk: the same rule as seed ${String(failure.sameAs)}; pnpm storm --seed ${String(failure.seed)})`
  const onMain = `  a seed can hit a fault already on main: pnpm storm --seed ${String(failure.seed)} in a checkout of origin/main checks it`
  return `${head}\n${onMain}\n  shrunk to ${String(failure.shrunk.draws)} draws over ${String(failure.shrunk.steps)} steps with ${failure.shrunk.actors.join(", ")}: pnpm storm --replay ${failure.file}, or the whole seed anywhere: pnpm storm --seed ${String(failure.seed)}`
}

export async function main(
  argv,
  { env = process.env, write = (text) => process.stdout.write(text), clock = () => performance.now() } = {},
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
    if (options.seed !== undefined || saved !== undefined) {
      const source = saved === undefined ? { seed: options.seed } : { draws: saved.draws }
      const done = await replayOne(sim, options, source, saved)
      const where = options.seed === undefined ? options.replay : `seed ${String(options.seed)}`
      const verdict =
        done.finding === undefined
          ? `clean ${where}: ${String(done.outcome.steps)} steps, trace ${done.hash}, saved ${done.file}`
          : `fail ${done.finding.rule} ${where} step ${String(done.finding.step)}: ${short(done.finding.detail)}\n  trace ${done.hash}, ${String(done.outcome.draws.length)} draws, saved ${done.file}`
      say(options.trace ? `${done.outcome.trace.join("\n")}\n${verdict}` : verdict, {
        ...(options.seed === undefined ? { replay: options.replay } : { seed: options.seed }),
        hash: done.hash,
        steps: done.outcome.steps,
        draws: done.outcome.draws.length,
        file: done.file,
        ...(done.finding === undefined ? {} : { finding: done.finding }),
        ...(options.trace ? { trace: done.outcome.trace } : {}),
      })
      return done.finding === undefined ? 0 : 1
    }
    const result = await runSeeds(sim, options, env, clock)
    const summary = `storm: ${String(result.seeds)} seeds from ${String(result.from)}${result.commit === "" || !result.picked ? "" : ` (picked by commit ${result.commit.slice(0, 10)})`} in ${result.seconds.toFixed(1)} s, ${result.msPerSeed.toFixed(1)} ms per seed: ${String(result.failures.length)} broke a rule`
    say([...result.failures.map(failureLine), summary].join("\n"), result)
    return result.failures.length > 0 ? 1 : 0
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
