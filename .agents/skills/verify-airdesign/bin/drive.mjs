import { existsSync, mkdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { designContext, openBrowser } from "./browser.mjs"
import { parseSteps } from "./drive-steps.mjs"
import { runSteps } from "./drive-verbs.mjs"
import { loadLine } from "./load.mjs"

function read(args) {
  const flags = { timeout: 5000, json: false, keep: false }
  const values = []
  const valued = ["--steps", "--timeout", "--base", "--before-run", "--after-run", "--out"]
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at]
    if (word === "--json") flags.json = true
    else if (word === "--keep") flags.keep = true
    else if (valued.includes(word)) {
      if (args[at + 1] === undefined) throw new Error(`${word} needs a value`)
      flags[word.slice(2)] = args[(at += 1)]
    } else if (word.startsWith("--")) throw new Error(`unknown flag ${word}`)
    else values.push(word)
  }
  flags.timeout = Number(flags.timeout)
  if (!Number.isFinite(flags.timeout) || flags.timeout <= 0) throw new Error("--timeout takes milliseconds")
  return { flags, values }
}

async function driveOn({ run, origin, steps, runtime, flags, out }) {
  const browser = await openBrowser()
  try {
    const context = await browser.newContext({ ...designContext, baseURL: origin })
    const page = await context.newPage()
    page.setDefaultTimeout(flags.timeout)
    const { kit } = await runtime.journeyKit({ run, name: "drive", page, context })
    mkdirSync(out, { recursive: true })
    const memory = path.join(runtime.scratchDir(run), "drive.json")
    const ctx = { page, kit, out, memory, timeout: flags.timeout, shots: 0 }
    return await runSteps(ctx, steps)
  } finally {
    await browser.close()
  }
}

function lines(results) {
  const said = []
  for (const result of results) {
    const mark = result.skipped ? "skip" : result.ok ? "ok  " : "FAIL"
    const time = result.ms === undefined ? "" : ` ${(result.ms / 1000).toFixed(1)}s`
    said.push(`${String(result.n).padStart(2)} ${mark} ${result.step}${time}`)
    if (result.value !== undefined) said.push(`        = ${result.value}`)
    if (result.picture !== undefined) said.push(`        ${result.picture}`)
    if (result.error) {
      said.push(`        looked for ${result.error.looked}`)
      said.push(`        on the page instead: ${result.error.instead.join(", ") || "nothing near it"}`)
      if (result.error.page) said.push(`        every control on the page: ${result.error.page}`)
    }
  }
  return said
}

function runReady(runtime, run) {
  if (run === undefined) throw new Error("name the run: verify-airdesign drive <run> <step>...")
  if (!existsSync(path.join(runtime.scratchDir(run), "state.json")))
    throw new Error(`no running instance for run ${run}; start one with verify-airdesign launch`)
  const state = runtime.readState(run)
  if (!state.ready) throw new Error(`run ${run} is not ready; check it with verify-airdesign doctor ${run}`)
  return state
}

function stepsFrom(flags, values) {
  const texts = flags.steps === undefined ? values : readFileSync(flags.steps, "utf8").split("\n")
  const parsed = parseSteps(texts)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.steps
}

async function single(values, flags, runtime) {
  const [run, ...rest] = values
  const steps = stepsFrom(flags, rest)
  const state = runReady(runtime, run)
  const out = path.resolve(flags.out ?? path.join(runtime.evidenceDir(run), `drive-${String(Date.now())}`))
  const results = await driveOn({ run, origin: state.origin, steps, runtime, flags, out })
  const ok = results.every((each) => each.ok)
  const fix = ok ? [] : [`next: open the picture, then rerun verify-airdesign drive ${run} with the step fixed`]
  return {
    code: ok ? 0 : 1,
    json: { run, ok, out, load: loadLine(), steps: results },
    text: [`drive ${run} ${ok ? "passed" : "failed"} at ${loadLine()}`, ...lines(results), ...fix],
  }
}

async function paired(values, flags, runtime) {
  const { cleaning, mergeBase, newCleanup, stackFor } = await import("./proof.mjs")
  const steps = stepsFrom(flags, values)
  const out = path.resolve(flags.out ?? runtime.evidenceDir(`drive-before-after-${String(Date.now())}`))
  const cleanup = newCleanup()
  const base = flags.base ?? mergeBase(runtime)
  return cleaning({
    cleanup,
    keep: flags.keep,
    runtime,
    body: async () => {
      const sides = {}
      for (const [key, run, ref] of [
        ["before", flags["before-run"], base],
        ["after", flags["after-run"], undefined],
      ]) {
        const at = await stackFor({ run, ref, runtime, cleanup })
        const state = runReady(runtime, at)
        const results = await driveOn({
          run: at,
          origin: state.origin,
          steps,
          runtime,
          flags,
          out: path.join(out, key),
        })
        sides[key] = { run: at, commit: state.commit, steps: results }
      }
      const pairs = sides.after.steps
        .filter((each) => each.picture !== undefined && each.ok)
        .map((each) => ({ step: each.step, before: sides.before.steps[each.n - 1]?.picture, after: each.picture }))
      const ok = sides.after.steps.every((each) => each.ok)
      const text = [`drive before ${base.slice(0, 12)} and after at ${loadLine()}`]
      for (const key of ["before", "after"]) text.push(`${key} (${sides[key].run}):`, ...lines(sides[key].steps))
      text.push("pairs:", ...pairs.map((pair) => `  ${pair.step}\n    before ${pair.before}\n    after  ${pair.after}`))
      return { code: ok ? 0 : 1, json: { ok, out, base, load: loadLine(), sides, pairs }, text }
    },
  })
}

export async function driveCommand(args, runtime) {
  let flags = { json: args.includes("--json") }
  try {
    const parsed = read(args)
    flags = parsed.flags
    const answer =
      flags.base !== undefined || flags["before-run"] !== undefined || flags["after-run"] !== undefined
        ? await paired(parsed.values, flags, runtime)
        : await single(parsed.values, flags, runtime)
    process.stdout.write(flags.json ? `${JSON.stringify(answer.json)}\n` : `${answer.text.join("\n")}\n`)
    return answer.code
  } catch (error) {
    const message = `verify-airdesign drive: ${String(error?.message ?? error)
      .split("\n")
      .join("\n  ")}`
    process.stderr.write(`${message}\n`)
    return 2
  }
}
