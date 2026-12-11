import { execFileSync, spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { load, loadLine } from "./load.mjs"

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
  }
  const valued = { "--block": "block", "--set": "set", "--base": "base", "--jobs": "jobs", "--only": "only" }
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at]
    if (word === "--json") flags.json = true
    else if (word === "--child") flags.child = true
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

const viewsBox = (repo, many) => (name) => {
  const tool = path.join(repo, ".agents/skills/verify-airdesign/bin", views)
  if (!existsSync(tool))
    return { box: "Views", status: "NOT RUN", evidence: "could not run: pnpm prove --views is not on this branch" }
  if (many)
    return {
      box: "Views",
      status: "NOT RUN",
      evidence: `not run for many blocks, since each run starts two app stacks: ${rerun(name, "Views")}`,
    }
  const ran = spawnSync(
    "node",
    [path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs"), "prove", "--views", name, "--json"],
    { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  )
  let read
  try {
    read = JSON.parse((ran.stdout ?? "").trim().split("\n").at(-1))
  } catch {
    const why = `${ran.stderr ?? ""}${ran.error?.message ?? ""}`.trim().split("\n")[0] || `exit ${String(ran.status)}`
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

async function childRun(repo, names, out, only) {
  const { proveBlock } = await sources(repo)
  for (const name of names) {
    const done = await proveBlock(name, viewsBox(repo, only !== "Views"), only)
    out.write(`${JSON.stringify({ name, boxes: done })}\n`)
  }
}

function slices(names, jobs) {
  const parts = Array.from({ length: jobs }, () => [])
  names.forEach((name, at) => parts[at % jobs].push(name))
  return parts.filter((part) => part.length > 0)
}

function inChildren(repo, names, jobs, only, onBlock) {
  const here = path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
  return Promise.all(
    slices(names, jobs).map(
      (part) =>
        new Promise((resolve, reject) => {
          const asked = ["prove", "--child", "--block", part.join(","), ...(only === undefined ? [] : ["--only", only])]
          const child = spawn("nice", ["-n", "10", "node", here, ...asked], {
            cwd: repo,
            stdio: ["ignore", "pipe", "inherit"],
          })
          let held = ""
          child.stdout.on("data", (chunk) => {
            held += chunk
            const lines = held.split("\n")
            held = lines.pop()
            for (const line of lines) if (line.startsWith("{")) onBlock(JSON.parse(line))
          })
          child.on("close", (code) =>
            code === 0 ? resolve() : reject(new Error(`a prove child exited ${String(code)}`)),
          )
        }),
    ),
  )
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
    const seconds = done.reduce((sum, box) => sum + (box.seconds ?? 0), 0)
    lines.push(
      `${name.padEnd(width)} ${boxes.map((box) => cell(done.find((each) => each.box === box)).padEnd(9)).join(" ")} ${seconds.toFixed(1)}`,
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
    await childRun(repo, flags.block.split(","), out, flags.only)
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
  const started = Date.now()
  const results = []
  const jobs = Math.min(
    names.length,
    flags.jobs ?? (names.length === 1 ? 1 : Math.max(1, Math.min(8, Math.floor(load().cores / 6)))),
  )
  if (jobs === 1) {
    const { proveBlock } = await sources(repo)
    const many = names.length > 1 && flags.only !== "Views"
    for (const name of names) results.push({ name, boxes: await proveBlock(name, viewsBox(repo, many), flags.only) })
  } else
    await inChildren(repo, names, jobs, flags.only, (done) => {
      results.push(done)
      if (!flags.json) err.write(`  ${String(results.length)}/${String(names.length)} ${done.name}\n`)
    })
  results.sort((left, right) => names.indexOf(left.name) - names.indexOf(right.name))
  const seconds = Math.round((Date.now() - started) / 100) / 10
  const folder = path.join(os.homedir(), "tmp", "prove", `block-${new Date().toISOString().replace(/[:.]/g, "-")}`)
  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(folder, "result.json"), `${JSON.stringify({ head, base, seconds, results }, null, 2)}\n`)
  const shown = table(results)
  if (flags.json) out.write(`${JSON.stringify({ head, seconds, failed: shown.failed, results })}\n`)
  else {
    for (const line of shown.lines) say(line)
    say(
      `${verdictLine(shown, names.length)}, in ${String(seconds)} s with ${String(jobs)} job${jobs === 1 ? "" : "s"}, ${loadLine()}`,
    )
    say(`every input and box: ${path.join(folder, "result.json")}`)
  }
  return shown.failed === 0 ? 0 : 1
}
