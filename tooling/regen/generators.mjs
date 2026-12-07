import fs from "node:fs"
import path from "node:path"
import { docs, loadWorkspace } from "ts-packwerk"
import { packsPage } from "../../scripts/packs-check.mjs"
import { timingRecords, timingRefusals, firstUnitTimings } from "../../scripts/timings.mjs"
import { readCeiling, todoCount } from "../../scripts/todo-ceiling.mjs"
import { unitSecondsFile } from "../../scripts/unit-test-files.mjs"
import { RegenError } from "./engine.mjs"
import { featureFolder, indexFile, journeyFolder, featureIndexIsStale, writeFeatureIndex } from "./feature-index.mjs"

const ceilingFile = "packwerk.yml"
const lockfile = "pnpm-lock.yaml"
const ceilingLine = /^todo_ceiling:.*$/m

const failure = ({ stdout = "", stderr = "" }) =>
  `${stderr}${stdout}`
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .slice(0, 3)
    .join(" | ")

const runCommand = (ctx, command) => {
  const result = ctx.run(command)
  if (result.status !== 0) throw new Error(failure(result) || `exited ${String(result.status)}`)
}

const packsStale = async (ctx) => {
  const workspace = await loadWorkspace(ctx.root)
  if (workspace.problems.length > 0) throw new RegenError(`pack config problem: ${workspace.problems[0]}`)
  const file = path.join(ctx.root, packsPage)
  const same = fs.existsSync(file) && fs.readFileSync(file, "utf8") === docs(workspace)
  return same ? [] : [{ file: packsPage, why: "differs from what the pack.yml files draw" }]
}

const todoCeilingStale = (ctx) => {
  const ceiling = readCeiling(fs.readFileSync(path.join(ctx.root, ceilingFile), "utf8"))
  const count = todoCount(ctx.root)
  if (ceiling === count) return []
  const why = `todo_ceiling is ${String(ceiling)} and pack_todo.yml lists ${String(count)}`
  if (ceiling === undefined || ceiling < count)
    return [
      {
        file: ceilingFile,
        why,
        decision:
          "a pack_todo.yml entry was added, and the baseline only shrinks; remove the entry or ask the owner to raise the ceiling",
        command: ["git", "checkout", "origin/main", "--", ceilingFile],
      },
    ]
  return [{ file: ceilingFile, why }]
}

const lowerTodoCeiling = (ctx) => {
  const file = path.join(ctx.root, ceilingFile)
  const text = fs.readFileSync(file, "utf8")
  if (!ceilingLine.test(text)) throw new Error(`${ceilingFile} has no todo_ceiling line`)
  fs.writeFileSync(file, text.replace(ceilingLine, `todo_ceiling: ${String(todoCount(ctx.root))}`))
}

const lockfileStale = (ctx) => {
  const result = ctx.run(["pnpm", "install", "--frozen-lockfile", "--lockfile-only", "--offline"])
  if (result.status === 0) return []
  const output = `${result.stderr}${result.stdout}`
  if (/OUTDATED_LOCKFILE|Regenerate the lockfile/.test(output))
    return [{ file: lockfile, why: "does not match the package.json files" }]
  throw new RegenError(`pnpm could not read the lockfile: ${failure(result)}`)
}

const timingStale = (ctx) => {
  const base = ctx.baseCommit()
  const paths = ctx.changed()
  const first = paths.includes(unitSecondsFile) ? firstUnitTimings(ctx.root, base) : {}
  const refused = timingRefusals(paths, first)
  return timingRecords
    .map(({ record }) => record)
    .filter((record) => refused.some((line) => line.startsWith(`${record} `)))
    .map((record) => ({
      file: record,
      why: "changed beside other files",
      command: ["git", "checkout", "origin/main", "--", record],
    }))
}

export const generators = [
  {
    name: "packs-page",
    check: "package-boundaries",
    writes: [packsPage],
    inputs: [
      "**/pack.yml",
      "**/pack_todo.yml",
      "packwerk.yml",
      "apps/*/src/**/*.{ts,tsx}",
      "packages/*/src/**/*.{ts,tsx}",
    ],
    command: ["pnpm", "exec", "ts-packwerk", "docs", "--out", packsPage],
    safe: true,
    stale: packsStale,
    fix: (ctx) => runCommand(ctx, ["pnpm", "exec", "ts-packwerk", "docs", "--out", packsPage]),
  },
  {
    name: "todo-ceiling",
    check: "package-boundaries",
    writes: [ceilingFile],
    inputs: ["**/pack_todo.yml", ceilingFile],
    command: ["pnpm", "regen", "--only", "todo-ceiling"],
    safe: true,
    stale: todoCeilingStale,
    fix: lowerTodoCeiling,
  },
  {
    name: "feature-index",
    check: "unit-tests",
    writes: [indexFile],
    inputs: [`${featureFolder}/*.md`, `${journeyFolder}/*.mjs`],
    command: ["pnpm", "regen", "--only", "feature-index"],
    safe: true,
    stale: (ctx) =>
      featureIndexIsStale(ctx.root) ? [{ file: indexFile, why: "does not list the feature pages and journeys" }] : [],
    fix: (ctx) => {
      writeFeatureIndex(ctx.root)
    },
  },
  {
    name: "lockfile",
    writes: [lockfile],
    inputs: [
      "package.json",
      "apps/*/package.json",
      "packages/*/package.json",
      "tooling/*/package.json",
      "pnpm-workspace.yaml",
      "patches/**",
    ],
    command: ["pnpm", "install", "--lockfile-only"],
    safe: true,
    stale: lockfileStale,
    fix: (ctx) => runCommand(ctx, ["pnpm", "install", "--lockfile-only"]),
  },
  {
    name: "timing-records",
    check: "timings",
    writes: timingRecords.map(({ record }) => record),
    inputs: timingRecords.map(({ record }) => record),
    command: ["pnpm", "timings"],
    safe: false,
    reason:
      "a timing record changes alone, in a pull request that changes nothing else, and its numbers come from a passing ci run",
    stale: timingStale,
  },
]
