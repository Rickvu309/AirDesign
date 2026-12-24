import { execFileSync, spawn } from "node:child_process"
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { defaultJobs, timeLeft } from "./prove-block.mjs"

const bin = path.dirname(fileURLToPath(import.meta.url))
vi.setConfig({ testTimeout: 60_000 })

let folder
let repo
const started = new Set()

const git = (...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.test", ...args], { cwd: repo, encoding: "utf8" })
const commit = (note) => git("commit", "-q", "--allow-empty", "--no-gpg-sign", "-m", note)
const put = (file, text) => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  writeFileSync(path.join(repo, file), text)
}

const provingBlocks = `import { appendFileSync, existsSync } from "node:fs"
import { setTimeout } from "node:timers/promises"
export const blockNames = () => ["area", "bar", "column", "donut"]
export async function proveBlock(name, views, only, onBox) {
  appendFileSync(process.env.PROVED, name + " " + process.pid + "\\n")
  while (name === process.env.WAITS && !existsSync("new.txt")) await setTimeout(10)
  const input = name === "area"
    ? { box: "Input", status: "FAIL", evidence: "rows null: throws", seconds: 1 }
    : { box: "Input", status: "PASS", evidence: "ok", seconds: 1 }
  onBox(input)
  if (name === process.env.CANNOT) return [{ box: "Views", status: "NOT RUN", evidence: process.env.WHY }]
  if (name === process.env.HELD) {
    process.stderr.write("holding " + name)
    await new Promise(() => setInterval(() => {}, 1000))
  }
  return [input]
}
`

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), "prove-block-"))
  repo = path.join(folder, "repo")
  mkdirSync(repo)
  git("init", "-q")
  put("apps/api/src/source-hooks.ts", "export {}\n")
  put("apps/api/src/testing/prove-block/index.ts", provingBlocks)
  put(
    ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs",
    `import { proveBlockCommand } from ${JSON.stringify(path.join(bin, "prove-block.mjs"))}
process.exitCode = await proveBlockCommand(process.argv.slice(3), { repo: ${JSON.stringify(repo)} })
`,
  )
  git("add", ".")
  commit("first")
})

afterEach(() => {
  for (const child of started) child.kill("SIGKILL")
  started.clear()
  rmSync(folder, { recursive: true, force: true })
})

const proved = () => {
  const file = path.join(folder, "proved")
  if (!existsSync(file)) return []
  const words = readFileSync(file, "utf8").trim().split("\n")
  rmSync(file)
  return words.map((line) => line.split(" ")[0])
}

function prove(args, env = {}) {
  const child = spawn(
    process.execPath,
    [path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs"), "prove", "--base", "HEAD", ...args],
    { cwd: repo, env: { ...process.env, HOME: folder, PROVED: path.join(folder, "proved"), ...env } },
  )
  started.add(child)
  const said = { out: "", err: "" }
  const waiting = []
  const look = () => {
    for (const wait of waiting) if (said.err.includes(wait.words)) wait.resolve()
  }
  child.stdout.on("data", (chunk) => (said.out += chunk))
  child.stderr.on("data", (chunk) => {
    said.err += chunk
    look()
  })
  const ended = new Promise((resolve) => {
    child.on("close", (code) => {
      started.delete(child)
      resolve({ ...said, code })
    })
  })
  const sees = (words) =>
    new Promise((resolve) => {
      waiting.push({ words, resolve })
      look()
    })
  return { child, ended, sees }
}

const four = ["--block", "all", "--jobs", "1"]

async function stopAt(held, signal = "SIGTERM") {
  const run = prove(four, { HELD: held })
  await run.sees("2/4 bar")
  await run.sees(`holding ${held}`)
  run.child.kill(signal)
  return run.ended
}

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

it("prints a line per finished block and each failing box before the run ends", async () => {
  const run = prove(four, { HELD: "column" })
  await run.sees("FAIL area Input: rows null: throws")
  await run.sees("2/4 bar PASS, 1.0 s")
  run.child.kill("SIGTERM")
  const { err } = await run.ended
  expect(err.indexOf("FAIL area Input")).toBeLessThan(err.indexOf("1/4 area FAIL Input"))
})

it("keeps --json to one line on stdout with the progress beside it", async () => {
  const { out, err, code } = await prove([...four, "--json"]).ended
  expect(JSON.parse(out).results.map(({ name }) => name)).toEqual(["area", "bar", "column", "donut"])
  expect(err).toContain("4/4 donut")
  expect(code).toBe(1)
})

it.each([
  ["SIGINT", 130],
  ["SIGTERM", 143],
])(
  "stops its children on %s, says how to continue, and the same command does only the rest",
  async (signal, status) => {
    const { err, code } = await stopAt("column", signal)
    expect(code).toBe(status)
    expect(err).toContain(
      "2 of 4 blocks finished and 2 saved. The same command does the other 2: pnpm prove --base HEAD --block all",
    )
    const pids = readFileSync(path.join(folder, "proved"), "utf8").trim().split("\n")
    expect(pids.map((line) => alive(Number(line.split(" ")[1])))).toEqual([false, false, false])
    expect(proved()).toEqual(["area", "bar", "column"])

    const rest = await prove(four).ended
    expect(proved()).toEqual(["column", "donut"])
    expect(rest.err).toContain("reuses 2 of 4 blocks")
    expect(rest.out).toContain("FAIL: 1 of 4 blocks fail a box (area)")
    const [last] = readdirSync(path.join(folder, "tmp/prove")).filter((name) => name.startsWith("block-"))
    const result = JSON.parse(readFileSync(path.join(folder, "tmp/prove", last, "result.json"), "utf8"))
    expect(Object.keys(result)).toEqual(["head", "base", "seconds", "results"])
    expect(result.results.map(({ name }) => name)).toEqual(["area", "bar", "column", "donut"])

    await prove(four).ended
    expect(proved()).toEqual(["area", "bar", "column", "donut"])
  },
)

it.each([
  ["--fresh", () => {}, ["--fresh"]],
  ["a new HEAD", () => commit("second"), []],
  ["an uncommitted change", () => put("new.txt", "x"), []],
  ["other installed packages", () => put("node_modules/.pnpm/lock.yaml", "x"), []],
])("proves every block again after %s", async (_what, change, more) => {
  writeFileSync(path.join(repo, ".git/info/exclude"), "node_modules\n")
  await stopAt("column")
  proved()
  change()
  await prove([...four, ...more]).ended
  expect(proved()).toEqual(["area", "bar", "column", "donut"])
})

it("does not lend a stopped run to another box or another list of blocks", async () => {
  await stopAt("column")
  proved()
  await prove([...four, "--only", "Input"]).ended
  expect(proved()).toHaveLength(4)
  await prove(["--block", "area,bar"]).ended
  expect(proved()).toHaveLength(2)
})

it.each([
  ["proves again a block whose box could not run", "could not run: no network", ["area", "column", "donut"]],
  ["proves again a block whose views could not start", "could not start: no browser", ["area", "column", "donut"]],
  ["keeps a block whose views are left out on purpose", "not run for many blocks, since", ["column", "donut"]],
])("%s, and what a cut write left whole", async (_what, why, rest) => {
  const run = prove(four, { CANNOT: "area", WHY: why, HELD: "column" })
  await run.sees("2/4 bar")
  await run.sees("holding column")
  run.child.kill("SIGKILL")
  await run.ended
  proved()
  const stopped = path.join(folder, "tmp/prove/stopped")
  appendFileSync(path.join(stopped, readdirSync(stopped)[0]), '{"name":"column","bo')
  await prove(four).ended
  expect(proved()).toEqual(rest)
})

it("saves nothing proved after the tree changes under the run", async () => {
  const run = prove(four, { WAITS: "bar", HELD: "column" })
  await run.sees("1/4 area")
  put("new.txt", "x")
  await run.sees("2/4 bar")
  run.child.kill("SIGTERM")
  expect((await run.ended).err).toContain("2 of 4 blocks finished and 1 saved")
})

it("says a time left only once ten blocks give it a basis", () => {
  expect(timeLeft(9, 200, 60_000)).toBe("")
  expect(timeLeft(10, 200, 60_000)).toBe(", about 20 min left")
  expect(timeLeft(50, 5, 300_000)).toBe(", about 30 s left")
  expect(timeLeft(50, 0, 300_000)).toBe("")
})

it("runs one block at a time per two cores and 4 GB, and always at least one", () => {
  expect(defaultJobs({ cores: 4, memory: 16e9 })).toBe(2)
  expect(defaultJobs({ cores: 8, memory: 34e9 })).toBe(4)
  expect(defaultJobs({ cores: 8, memory: 8.6e9 })).toBe(2)
  expect(defaultJobs({ cores: 48, memory: 200e9 })).toBe(8)
  expect(defaultJobs({ cores: 1, memory: 2e9 })).toBe(1)
})
