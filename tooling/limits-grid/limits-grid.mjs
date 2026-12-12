import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const gridTest = "apps/api/src/testing/limits-grid/limits-grid.test.ts"
const settleMs = 75_000
const bar = 2_000

export const gridUsage = `pnpm limits-grid --out <folder> [--load <busy loops>] [--corners a,b] [--ops x,y] [--crowd <accounts>]

Plants each corner of the limits grid in a fresh test stack (apps/api/src/testing/limits-grid/grid-corners.ts) and drives
every operation in grid-ops.ts through the real routes while a second account edits, opens and reads. Each cell is
the longest stretch of the API thread's own CPU. --load starts that many busy loops of its own for the whole run and
stops them at the end. --crowd plants the corner once for each of that many accounts and has every account open,
read, present, share and make a template of its deck at once, one row per corner. Rows go to <folder>/grid.jsonl and each corner's output to <folder>/<corner>.log; the table
prints at the end. Run one at a time on a worktree: corners share its test Postgres.`

export function parseGridArgs(argv) {
  const asked = { load: 0, corners: undefined, ops: undefined, out: undefined, crowd: undefined }
  for (let at = 0; at < argv.length; at += 2) {
    const [flag, value] = [argv[at], argv[at + 1]]
    if (value === undefined) return { error: `${flag} needs a value` }
    if (flag === "--load") asked.load = Number(value)
    else if (flag === "--corners") asked.corners = value.split(",")
    else if (flag === "--ops") asked.ops = value.split(",")
    else if (flag === "--out") asked.out = value
    else if (flag === "--crowd") asked.crowd = Number(value)
    else return { error: `unknown ${flag}` }
  }
  if (asked.out === undefined) return { error: "--out is required" }
  if (!Number.isInteger(asked.load) || asked.load < 0) return { error: "--load takes a whole number" }
  return asked
}

const seconds = (ms) => (ms / 1_000).toFixed(1)

export function gridTable(rows) {
  const corners = [...new Set(rows.map((row) => row.corner))]
  const ops = [...new Set(rows.map((row) => row.op))]
  const cell = new Map(rows.map((row) => [`${row.corner}|${row.op}`, row]))
  const lines = [`| operation | ${corners.join(" | ")} |`, `| --- |${corners.map(() => " --- |").join("")}`]
  for (const op of ops) {
    const shown = corners.map((corner) => {
      const row = cell.get(`${corner}|${op}`)
      if (row === undefined) return ""
      const text = seconds(row.longest)
      return row.longest > bar ? `**${text}**` : text
    })
    lines.push(`| ${op} | ${shown.join(" | ")} |`)
  }
  const most = (pick) => corners.map((corner) => Math.max(...rows.filter((row) => row.corner === corner).map(pick)))
  lines.push(`| most RSS, MB | ${most((row) => row.rss).join(" | ")} |`)
  lines.push(`| most heap, MB | ${most((row) => row.heap).join(" | ")} |`)
  const over = rows.filter((row) => row.longest > bar)
  const loads = rows.map((row) => row.load)
  const said = `${String(over.length)} of ${String(rows.length)} cells over ${seconds(bar)} s, at load ${String(Math.min(...loads))} to ${String(Math.max(...loads))}`
  const ended = new Map()
  for (const row of rows.filter((each) => each.outcome !== undefined && each.outcome !== "ok")) {
    const key = `${row.op}: ${row.outcome}`
    ended.set(key, [...(ended.get(key) ?? []), row.corner])
  }
  const answered = [...ended].map(([key, where]) => `${key} in ${where.join(", ")}`).join("\n")
  return { table: lines.join("\n"), over, said, answered }
}

export function readRows(file) {
  if (!fs.existsSync(file)) return []
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line))
}

function busyLoops(count) {
  const busy = `const parent = process.ppid; for (let spin = 0; ; spin += 1) if (spin % 10000000 === 0 && process.ppid !== parent) process.exit()`
  const loops = Array.from({ length: count }, () => spawn(process.execPath, ["-e", busy], { stdio: "ignore" }))
  const stop = () => {
    for (const loop of loops) loop.kill()
  }
  for (const [signal, code] of [
    ["SIGINT", 130],
    ["SIGTERM", 143],
    ["SIGHUP", 129],
  ])
    process.once(signal, () => {
      stop()
      process.exit(code)
    })
  return stop
}

function cornerNames(out) {
  const list = path.join(out, "corners.json")
  spawnSync("pnpm", ["exec", "vitest", "run", gridTest], {
    cwd: root,
    env: { ...process.env, LIMITS_GRID_LIST: list },
    stdio: "ignore",
  })
  return JSON.parse(fs.readFileSync(list, "utf8"))
}

function measure(out, corner, ops, crowd) {
  const log = fs.openSync(path.join(out, `${corner}.log`), "a")
  const env = { ...process.env, LIMITS_GRID: path.join(out, "grid.jsonl"), LIMITS_GRID_CORNER: corner }
  if (ops !== undefined) env.LIMITS_GRID_OPS = ops.join(",")
  if (crowd !== undefined) env.LIMITS_GRID_CROWD = String(crowd)
  spawnSync("pnpm", ["exec", "vitest", "run", gridTest], { cwd: root, env, stdio: ["ignore", log, log] })
  fs.closeSync(log)
}

async function main() {
  const asked = parseGridArgs(process.argv.slice(2))
  if ("error" in asked) {
    console.error(`${asked.error}\n\n${gridUsage}`)
    process.exit(2)
  }
  fs.mkdirSync(asked.out, { recursive: true })
  const stop = busyLoops(asked.load)
  try {
    if (asked.load > 0) await new Promise((resolve) => setTimeout(resolve, settleMs))
    for (const corner of cornerNames(asked.out)) {
      if (asked.corners !== undefined && !asked.corners.includes(corner.name)) continue
      console.log(`limits grid: ${corner.name}`)
      if (asked.crowd !== undefined) {
        measure(asked.out, corner.name, undefined, asked.crowd)
        continue
      }
      measure(asked.out, corner.name, asked.ops)
      if (asked.ops === undefined && corner.apart !== undefined) measure(asked.out, corner.name, corner.apart)
    }
  } finally {
    stop()
  }
  const { table, said, answered } = gridTable(readRows(path.join(asked.out, "grid.jsonl")))
  console.log(`${table}\n\n${said}\n\nNot landed or not read:\n${answered}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
