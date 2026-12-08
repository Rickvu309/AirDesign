import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { knowsMain } from "../../scripts/checked.mjs"

export const ceilingFile = "packages/taste/files/verdict-ceiling.json"
const ceilingTest = "packages/taste/src/verdict-ceiling.test.ts"

export const readVerdictCeiling = (text) => {
  const value = JSON.parse(text)?.failingPairs
  if (!Number.isInteger(value) || value < 0) throw new Error(`${ceilingFile} failingPairs must be a whole number`)
  return value
}

export const verdictCeilingFault = ({ ceiling, mainCeiling }) => {
  if (mainCeiling !== undefined && ceiling > mainCeiling)
    return `failingPairs ${ceiling} is above origin/main (${mainCeiling}); it only goes down`
  return undefined
}

export const reportArguments = (args) => {
  const report = args.includes("--report")
  const final = args.includes("--final")
  if (final && !report) throw new Error("--final goes with --report")
  return { report, final }
}

const checkCeiling = (root) => {
  const ceiling = readVerdictCeiling(readFileSync(path.join(root, ceilingFile), "utf8"))
  if (!knowsMain(root)) {
    console.error("origin/main is missing, so the verdict ceiling cannot be compared")
    return 1
  }
  const shown = spawnSync("git", ["show", `origin/main:${ceilingFile}`], { cwd: root, encoding: "utf8" })
  const mainCeiling = shown.status === 0 ? readVerdictCeiling(shown.stdout) : undefined
  const fault = verdictCeilingFault({ ceiling, mainCeiling })
  if (fault !== undefined) {
    console.error(fault)
    return 1
  }
  console.log(
    `verdict failingPairs ceiling ${ceiling}${mainCeiling === undefined ? " (none on origin/main yet)" : `, origin/main allows ${mainCeiling}`}`,
  )
  return 0
}

const report = (root, final) => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "verdict-counts-"))
  const countsFile = path.join(folder, "counts.json")
  try {
    const run = spawnSync("pnpm", ["exec", "vitest", "run", ceilingTest], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, VERDICT_COUNTS_FILE: countsFile, ...(final ? { VERDICTS_FINAL: "1" } : {}) },
    })
    let counts
    try {
      counts = JSON.parse(readFileSync(countsFile, "utf8"))
    } catch {
      process.stderr.write(`${run.stdout ?? ""}${run.stderr ?? ""}`)
      console.error("the verdict count did not finish")
      return 1
    }
    console.log(
      `verdict pairs: ${counts.failing} failing (ceiling ${counts.ceiling}), ${counts.provisional} provisional`,
    )
    if (counts.stale?.length > 0) console.log(`stale sheets: ${counts.stale.join(", ")}`)
    if (run.status !== 0) process.stderr.write(`${run.stdout ?? ""}${run.stderr ?? ""}`)
    return run.status === 0 ? 0 : 1
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

const run = () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
  const { report: reporting, final } = reportArguments(process.argv.slice(2))
  return reporting ? report(root, final) : checkCeiling(root)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = run()
