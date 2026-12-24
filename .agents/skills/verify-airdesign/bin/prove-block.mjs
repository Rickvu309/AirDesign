import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { listenForInterrupt } from "./interruptions.mjs"
import { load, loadLine } from "./load.mjs"
import { inChildren } from "./prove-block-children.mjs"
import { notForMany, savedRun } from "./prove-block-saved.mjs"

const boxes = ["Input", "Sizes", "Styles", "Hard data", "Old decks", "Bound", "Views"]
const views = "prove-views.mjs"

export class UsageError extends Error {}

export function readBlockArgs(args) {
  const flags = {
    json: false,
    jobs: undefined,
    block: undefined,
    set: undefined,
    base: undefined,
    only: undefined,
    child: false,
    many: false,
    fresh: false,
  }
  const valued = { "--block": "block", "--set": "set", "--base": "base", "--jobs": "jobs", "--only": "only" }
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at]
    if (word === "--json") flags.json = true
    else if (word === "--child") flags.child = true
    else if (word === "--many") flags.many = true
    else if (word === "--fresh") flags.fresh = true
    else if (word in valued) {
      const value = args[at + 1]
      if (value === undefined || value.startsWith("--")) throw new UsageError(`${word} needs a value`)
      flags[valued[word]] = value
      at += 1
    } else throw new UsageError(`unknown flag ${word}`)
  }
  if (flags.set !== undefined && flags.set.toUpperCase() !== "BLOCK")
    throw new UsageError(`prove-block takes --set BLOCK, not --set ${flags.set}`)
  if ((flags.block === undefined) === (flags.set === undefined))
    throw new UsageError(
      "name the blocks: --block <name>, --block a,b, --block all, or --set BLOCK for every block the diff touches",
    )
  if (flags.jobs !== undefined && !/^[1-9]\d*$/.test(flags.jobs)) throw new UsageError("--jobs takes a whole number")
  const only =
    flags.only === undefined ? undefined : boxes.find((box) => box.toLowerCase() === flags.only.toLowerCase())
  if (flags.only !== undefined && only === undefined)
    throw new UsageError(`--only takes one box: ${boxes.map((box) => `"${box}"`).join(", ")}`)
  return { ...flags, only, jobs: flags.jobs === undefined ? undefined : Number(flags.jobs) }
}

const sources = async (repo) => {
  await import(pathToFileURL(path.join(repo, "apps/api/src/source-hooks.ts")).href)
  return import(pathToFileURL(path.join(repo, "apps/api/src/testing/prove-block/index.ts")).href)
}

export async function touchedBlocks(repo, base, all) {
  const changed = execFileSync("git", ["diff", "--name-only", "--no-renames", `${base}...HEAD`], {
    cwd: repo,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean)
  const { reach } = await import(pathToFileURL(path.join(repo, "tooling/skiair/adapter.mjs")).href)
  const reached = reach(changed)
  if (reached === undefined) return all
  const named = new Set(reached.filter((id) => id.startsWith("block/")).map((id) => id.slice("block/".length)))
  return all.filter((name) => named.has(name))
}

async function output(command, args, cwd) {
  const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"] })
  let interrupted = false
  const unlisten = listenForInterrupt((signal) => {
    interrupted = true
    child.kill(signal)
  })
  const said = { stdout: "", stderr: "" }
  for (const stream of ["stdout", "stderr"])
    child[stream].setEncoding("utf8").on("data", (chunk) => {
      said[stream] += chunk
    })
  const status = await new Promise((resolve) => {
    child.on("error", (error) => resolve(error.message))
    child.on("close", (code) => resolve(`exit ${String(code)}`))
  })
  unlisten()
  if (interrupted) process.exit(1)
  return { ...said, status }
}

const viewsBox = (repo, many) => async (name) => {
  const tool = path.join(repo, ".agents/skills/verify-airdesign/bin", views)
  if (!existsSync(tool))
    return { box: "Views", status: "NOT RUN", evidence: "could not run: pnpm prove --views is not on this branch" }
  if (many)
    return {
      box: "Views",
      status: "NOT RUN",
      evidence: `${notForMany}, since each run starts two app stacks: ${rerun(name, "Views")}`,
    }
  const ran = await output(
    "node",
    [path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs"), "prove", "--views", name, "--json"],
    repo,
  )
  let read
  try {
    read = JSON.parse(ran.stdout.trim().split("\n").at(-1))
  } catch {
    const why = ran.stderr.trim().split("\n")[0] || ran.status
    return { box: "Views", status: "NOT RUN", evidence: `could not run: ${why}` }
  }
  const done = read.boxes ?? []
  const shown = done.find((box) => box.status === "FAIL") ?? done.find((box) => box.status === "NOT RUN") ?? done[0]
  return {
    box: "Views",
    status: read.verdict === "PASS" ? "PASS" : read.verdict === "FAIL" ? "FAIL" : "NOT RUN",
    evidence: shown?.evidence ?? read.verdict,
  }
}

export const rerun = (name, box) => `pnpm prove --block ${name} --only "${box}"`

async function childRun(repo, names, out, flags) {
  process.stdin.on("end", () => process.exit(1))
  process.stdin.resume().unref()
  const { proveBlock } = await sources(repo)
  const say = (line) => out.write(`${JSON.stringify(line)}\n`)
  for (const name of names) {
    const boxes = await proveBlock(name, viewsBox(repo, flags.many), flags.only, (box) => {
      if (box.status === "FAIL") say({ name, failed: box })
    })
    say({ name, boxes })
  }
}

export const defaultJobs = ({ cores = load().cores, memory = os.totalmem() } = {}) =>
  Math.max(1, Math.min(8, Math.floor(cores / 2), Math.floor(memory / 4e9)))

const leastForEstimate = 10

export function timeLeft(finished, left, ms) {
  if (finished < leastForEstimate || left === 0) return ""
  const seconds = ((ms / finished) * left) / 1000
  return seconds < 90
    ? `, about ${String(Math.ceil(seconds / 10) * 10)} s left`
    : `, about ${String(Math.round(seconds / 60))} min left`
}

const secondsOf = (done) => done.reduce((sum, box) => sum + (box.seconds ?? 0), 0).toFixed(1)

const blockLine = ({ name, boxes: done }) => {
  const failing = done.filter((box) => box.status === "FAIL").map((box) => box.box)
  return `${name} ${failing.length === 0 ? "PASS" : `FAIL ${failing.join(", ")}`}, ${secondsOf(done)} s`
}

const toContinue = (args, finished, count, saved) => {
  const words = args.filter((word) => word !== "--fresh").map((word) => (/^[\w,./-]+$/.test(word) ? word : `"${word}"`))
  const kept = saved.count()
  const next =
    kept === 0
      ? "starts over"
      : `does the other ${String(count - kept)}${saved.saving() ? "" : ", once the tree is clean at this HEAD again"}`
  return `stopped with ${String(finished)} of ${String(count)} blocks finished and ${String(kept)} saved. The same command ${next}: pnpm prove ${words.join(" ")}`
}

const short = (value) => {
  const text = JSON.stringify(value)
  return text.length > 200 ? `${text.slice(0, 197)}... (whole input in result.json)` : text
}

const cell = (box) => (box === undefined ? "-" : box.status === "NOT RUN" ? "n/r" : box.status)

export function table(results) {
  const lines = []
  if (results.length === 1) {
    const [{ name, boxes: done }] = results
    lines.push(`${"box".padEnd(10)} ${"status".padEnd(8)} ${"seconds".padStart(7)}  evidence`)
    for (const box of done) {
      lines.push(
        `${box.box.padEnd(10)} ${box.status.padEnd(8)} ${String(box.seconds ?? "").padStart(7)}  ${box.evidence}`,
      )
      if (box.input !== undefined) lines.push(`${"".padEnd(28)}input: ${short(box.input)}`)
      if (box.status === "FAIL") lines.push(`${"".padEnd(28)}next: ${rerun(name, box.box)}`)
    }
    const failing = done.some((box) => box.status === "FAIL") ? [name] : []
    return { lines, failed: failing.length, failing }
  }
  const width = Math.max(5, ...results.map(({ name }) => name.length))
  lines.push(`${"block".padEnd(width)} ${boxes.map((box) => box.padEnd(9)).join(" ")} seconds`)
  for (const { name, boxes: done } of results) {
    lines.push(
      `${name.padEnd(width)} ${boxes.map((box) => cell(done.find((each) => each.box === box)).padEnd(9)).join(" ")} ${secondsOf(done)}`,
    )
  }
  lines.push("", "by box:")
  for (const box of boxes.filter((each) => results.some(({ boxes: done }) => done.some((run) => run.box === each)))) {
    const failing = results.filter(({ boxes: done }) => done.find((each) => each.box === box)?.status === "FAIL")
    const open = results.filter(({ boxes: done }) => done.find((each) => each.box === box)?.status === "NOT RUN")
    lines.push(
      `  ${box.padEnd(9)} ${String(failing.length).padStart(3)} fail, ${String(open.length).padStart(3)} could not run, ${String(results.length - failing.length - open.length).padStart(3)} pass${failing.length > 0 ? `: ${failing.map(({ name }) => name).join(", ")}` : ""}`,
    )
  }
  lines.push("", "first failure of each failing box:")
  for (const { name, boxes: done } of results)
    for (const box of done.filter((each) => each.status === "FAIL"))
      lines.push(`  ${name} ${box.box}: ${box.evidence}`, `    next: ${rerun(name, box.box)}`)
  const failing = results.filter(({ boxes: done }) => done.some((box) => box.status === "FAIL")).map(({ name }) => name)
  return { lines, failed: failing.length, failing }
}

export const verdictLine = ({ failed, failing }, count) =>
  `${failed === 0 ? "PASS" : "FAIL"}: ${String(failed)} of ${String(count)} block${count === 1 ? "" : "s"} fail a box${failed === 0 ? "" : ` (${failing.join(", ")})`}`

export async function proveBlockCommand(args, { repo, out = process.stdout, err = process.stderr }) {
  let flags
  try {
    flags = readBlockArgs(args)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    err.write(`prove: ${error.message}\n`)
    return 2
  }
  if (flags.child) {
    await childRun(repo, flags.block.split(","), out, flags)
    return 0
  }
  const { blockNames } = await sources(repo)
  const all = blockNames()
  const base =
    flags.base ?? execFileSync("git", ["merge-base", "HEAD", "origin/main"], { cwd: repo, encoding: "utf8" }).trim()
  const names =
    flags.set !== undefined
      ? await touchedBlocks(repo, base, all)
      : flags.block === "all"
        ? all
        : flags.block.split(",").filter(Boolean)
  const unknown = names.filter((name) => !all.includes(name))
  if (unknown.length > 0) {
    err.write(`prove: no block ${unknown.join(", ")}; pnpm prove --block all proves every block\n`)
    return 2
  }
  const head = execFileSync("git", ["rev-parse", "--short=10", "HEAD"], { cwd: repo, encoding: "utf8" }).trim()
  const say = (line) => (flags.json ? undefined : out.write(`${line}\n`))
  say(
    `prove ${names.length === 1 ? `block ${names[0]}` : `${String(names.length)} blocks`} at HEAD ${head}, ${loadLine()}`,
  )
  if (names.length === 0) {
    say("no block is touched by this diff; nothing to prove")
    return 0
  }
  const many = names.length > 1 && flags.only !== "Views"
  const saved = savedRun({ repo, base, names, only: flags.only })
  const results = flags.fresh ? [] : saved.held
  const reused = results.length
  saved.start(results)
  const tell = (line) => err.write(`  ${line}\n`)
  if (reused > 0)
    tell(
      `reuses ${String(reused)} of ${String(names.length)} blocks a stopped run finished at this HEAD; --fresh starts over`,
    )
  else if (saved.refused !== undefined && !flags.fresh)
    tell(`starts over: ${saved.refused} since the run that was stopped`)
  if (many && saved.dirty) tell("the tree has uncommitted changes, so a stopped run starts over")
  const started = Date.now()
  const left = names.filter((name) => !results.some((done) => done.name === name))
  const jobs = Math.max(1, Math.min(left.length, flags.jobs ?? defaultJobs()))
  const stopped = await inChildren(repo, left, jobs, { only: flags.only, many }, (line) => {
    if (line.failed !== undefined) {
      tell(`FAIL ${line.name} ${line.failed.box}: ${line.failed.evidence}`)
      tell(`  next: ${rerun(line.name, line.failed.box)}`)
      return
    }
    results.push(line)
    if (saved.saving() && !saved.save(line))
      tell("the tree changed under this run, so blocks from here on are not saved")
    const time = timeLeft(results.length - reused, names.length - results.length, Date.now() - started)
    tell(`${String(results.length)}/${String(names.length)} ${blockLine(line)}${time}`)
  })
  if (stopped !== undefined) {
    err.write(`prove: ${stopped.signal ?? stopped.broke}; ${toContinue(args, results.length, names.length, saved)}\n`)
    return stopped.signal === undefined ? 1 : 128 + os.constants.signals[stopped.signal]
  }
  results.sort((left, right) => names.indexOf(left.name) - names.indexOf(right.name))
  const seconds = Math.round((Date.now() - started) / 100) / 10
  const folder = path.join(os.homedir(), "tmp", "prove", `block-${new Date().toISOString().replace(/[:.]/g, "-")}`)
  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(folder, "result.json"), `${JSON.stringify({ head, base, seconds, results }, null, 2)}\n`)
  saved.end()
  const shown = table(results)
  if (flags.json) out.write(`${JSON.stringify({ head, seconds, failed: shown.failed, results })}\n`)
  else {
    for (const line of shown.lines) say(line)
    say(
      `${verdictLine(shown, names.length)}, in ${String(seconds)} s with ${String(jobs)} job${jobs === 1 ? "" : "s"}, ${loadLine()}${reused === 0 ? "" : `; ${String(reused)} blocks came from the stopped run`}`,
    )
    say(`every input and box: ${path.join(folder, "result.json")}`)
  }
  return shown.failed === 0 ? 0 : 1
}
