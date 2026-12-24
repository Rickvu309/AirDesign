import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { docs, loadWorkspace, runCli } from "ts-packwerk"
import YAML from "yaml"
import { worktreeFiles } from "../shared/git-files.mjs"
import { packsPage } from "../boundaries/packs-check.mjs"
import { timingRecords, timingRefusals, firstUnitTimings } from "../timings/timings.mjs"
import { readCeiling, todoCount } from "../boundaries/todo-ceiling.mjs"
import { unitSecondsFile } from "../test-selection/unit-test-files.mjs"
import { RegenError } from "./engine.mjs"
import {
  featureFolder,
  featureIndexIsStale,
  indexFile,
  indexIsMissing,
  journeyFolder,
  writeFeatureIndex,
} from "./feature-index.mjs"
import { blockNames, catalogInputs, catalogStale, catalogWrites, writeCatalog } from "./taste-catalog.mjs"
import {
  operationInputs,
  operationList,
  operationWrites,
  operationsStale,
  writeOperations,
} from "./agent-operations.mjs"
import { versionFile, versionStale, writeVersion } from "./product-version.mjs"
import { changelogFaults, changelogFile } from "../release/changelog.mjs"
import { exampleFile, exampleStale, settingsFile, writeExample } from "./env-example.mjs"
import { docsInputs, docsStale, docsWrites, writeDocs } from "./site-docs.mjs"
import { trustedFile, trustedInputs, trustedStale, writeTrusted } from "./trusted-logos.mjs"
import { licenceInputs, licenceStale, licenceWrites, writeLicence } from "../licence/licence.mjs"

const ceilingFile = "packwerk.yml"
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

export const declaredDoors = (root) =>
  worktreeFiles(root, ["pack.yml", ":(glob)**/pack.yml"]).flatMap((file) => {
    const door = YAML.parse(fs.readFileSync(path.join(root, file), "utf8"))?.door
    const folder = path.posix.dirname(file)
    return door === null || typeof door !== "object"
      ? []
      : [{ folder, files: Object.keys(door).map((name) => path.posix.join(folder, name)) }]
  })

const depth = (folder) => (folder === "." ? 0 : folder.length)
const ownerOf = (folders, file) =>
  folders
    .filter((folder) => file.startsWith(`${folder}/`))
    .reduce((deepest, folder) => (depth(folder) > depth(deepest) ? folder : deepest), ".")

export const ownDoors = (root) => {
  const folders = worktreeFiles(root, ["pack.yml", ":(glob)**/pack.yml"]).map((file) => path.posix.dirname(file))
  return declaredDoors(root).flatMap(({ folder, files }) => files.filter((file) => ownerOf(folders, file) === folder))
}

const doors = declaredDoors(repoRoot)
export const doorFiles = ownDoors(repoRoot)

const packwerk = async (argv) => {
  const out = []
  const err = []
  const status = await runCli(argv, { out: (line) => out.push(line), err: (line) => err.push(line) })
  return { status, out: out.join("\n"), err }
}

const doorsStale = async (ctx) => {
  const result = await packwerk(["generate", "--dry-run", "--json", "--root", ctx.root])
  if (result.status !== 0) throw new RegenError(`ts-packwerk generate refused: ${result.err.slice(0, 3).join(" | ")}`)
  return JSON.parse(result.out).written.map(({ file, difference }) => ({ file, why: difference }))
}

const writeDoors = async (ctx) => {
  const result = await packwerk(["generate", "--root", ctx.root])
  if (result.status !== 0) throw new Error(result.err.slice(0, 3).join(" | ") || `exited ${String(result.status)}`)
}
const lockfile = "pnpm-lock.yaml"
const ceilingLine = /^( {2}todo_ceiling:).*$/m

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

const ceilingText = (ctx) => {
  const file = path.join(ctx.root, ceilingFile)
  if (!fs.existsSync(file))
    throw new RegenError(
      `${ceilingFile} is missing. Restore it: git checkout ${ctx.base ?? "origin/main"} -- ${ceilingFile}`,
    )
  return fs.readFileSync(file, "utf8")
}

const packsStale = async (ctx) => {
  ceilingText(ctx)
  const workspace = await loadWorkspace(ctx.root)
  if (workspace.problems.length > 0) throw new RegenError(`pack config problem: ${workspace.problems[0]}`)
  const file = path.join(ctx.root, packsPage)
  const same = fs.existsSync(file) && fs.readFileSync(file, "utf8") === docs(workspace)
  return same ? [] : [{ file: packsPage, why: "differs from what the pack.yml files draw" }]
}

const todoCeilingStale = (ctx) => {
  const ceiling = readCeiling(ceilingText(ctx))
  const count = todoCount(ctx.root)
  if (ceiling === count) return []
  if (ceiling === undefined)
    return [
      {
        file: ceilingFile,
        why: `${ceilingFile} has no metadata.todo_ceiling line and the todo files list ${String(count)}`,
        decision: `add metadata.todo_ceiling to ${ceilingFile}; the owner sets where the baseline starts`,
        command: null,
      },
    ]
  const why = `todo_ceiling is ${String(ceiling)} and the todo files list ${String(count)}`
  if (ceiling < count)
    return [
      {
        file: ceilingFile,
        why,
        decision:
          "a pack_todo.yml or packwerk_todo.yml entry was added, and the baseline only shrinks; fix the violation, give the file a home (a root config file goes in the layout of the root pack.yml), or ask the owner to raise the ceiling",
        command: null,
      },
    ]
  return [{ file: ceilingFile, why }]
}

const lowerTodoCeiling = (ctx) => {
  const file = path.join(ctx.root, ceilingFile)
  const text = ceilingText(ctx)
  if (!ceilingLine.test(text)) throw new Error(`${ceilingFile} has no metadata.todo_ceiling line`)
  fs.writeFileSync(file, text.replace(ceilingLine, `$1 ${String(todoCount(ctx.root))}`))
}

const lockfileStale = (ctx) => {
  if (!fs.existsSync(path.join(ctx.root, lockfile))) return [{ file: lockfile, why: "is missing" }]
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
      command: ["git", "checkout", ctx.base ?? "origin/main", "--", record],
    }))
}

export const generators = [
  {
    name: "packs-page",
    check: "package-boundaries",
    writes: [packsPage],
    whole: [packsPage],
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
    name: "doors",
    check: "package-boundaries",
    writes: doors.flatMap(({ files }) => files),
    whole: doorFiles,
    inputs: ["**/pack.yml", ...doors.map(({ folder }) => `${folder}/**`)],
    command: ["pnpm", "exec", "ts-packwerk", "generate"],
    safe: true,
    stale: doorsStale,
    fix: writeDoors,
  },
  {
    name: "todo-ceiling",
    check: "package-boundaries",
    writes: [ceilingFile],
    part: true,
    inputs: ["**/pack_todo.yml", "packwerk_todo.yml", ceilingFile],
    command: ["pnpm", "regen", "--only", "todo-ceiling"],
    safe: true,
    stale: todoCeilingStale,
    fix: lowerTodoCeiling,
  },
  {
    name: "feature-index",
    check: "unit-tests",
    writes: [indexFile],
    part: true,
    inputs: [`${featureFolder}/*.md`, `${journeyFolder}/*.mjs`],
    command: ["pnpm", "regen", "--only", "feature-index"],
    safe: true,
    stale: (ctx) => {
      if (indexIsMissing(ctx.root)) return [{ file: indexFile, why: "is missing" }]
      return featureIndexIsStale(ctx.root)
        ? [{ file: indexFile, why: "does not list the feature pages and journeys" }]
        : []
    },
    fix: (ctx) => {
      writeFeatureIndex(ctx.root)
    },
  },
  {
    name: "taste-catalog",
    check: "unit-tests",
    writes: catalogWrites,
    whole: catalogWrites.filter((file) => file !== blockNames),
    inputs: catalogInputs,
    command: ["pnpm", "regen", "--only", "taste-catalog"],
    safe: true,
    stale: (ctx) => catalogStale(ctx.root),
    fix: (ctx) => {
      writeCatalog(ctx.root)
    },
  },
  {
    name: "agent-operations",
    check: "unit-tests",
    writes: operationWrites,
    whole: [operationList],
    inputs: operationInputs,
    command: ["pnpm", "regen", "--only", "agent-operations"],
    safe: true,
    stale: (ctx) => operationsStale(ctx.root),
    fix: (ctx) => {
      writeOperations(ctx.root)
    },
  },
  {
    name: "product-version",
    check: "unit-tests",
    writes: [versionFile],
    whole: [versionFile],
    inputs: ["package.json"],
    command: ["pnpm", "regen", "--only", "product-version"],
    safe: true,
    stale: (ctx) => versionStale(ctx.root),
    fix: (ctx) => {
      writeVersion(ctx.root)
    },
  },
  {
    name: "env-example",
    check: "unit-tests",
    writes: [exampleFile],
    whole: [exampleFile],
    inputs: [settingsFile, "apps/api/src/platform/admin-settings-table.ts"],
    command: ["pnpm", "regen", "--only", "env-example"],
    safe: true,
    stale: (ctx) => exampleStale(ctx.root),
    fix: (ctx) => writeExample(ctx.root),
  },
  {
    name: "site-docs",
    check: "unit-tests",
    writes: docsWrites,
    whole: docsWrites,
    inputs: docsInputs,
    command: ["pnpm", "regen", "--only", "site-docs"],
    safe: true,
    stale: docsStale,
    fix: writeDocs,
  },
  {
    name: "trusted-logos",
    check: "unit-tests",
    writes: [trustedFile],
    whole: [trustedFile],
    inputs: trustedInputs,
    command: ["pnpm", "regen", "--only", "trusted-logos"],
    safe: true,
    stale: (ctx) => trustedStale(ctx.root),
    fix: (ctx) => writeTrusted(ctx.root),
  },
  {
    name: "licence",
    check: "licence",
    writes: licenceWrites,
    whole: ["NOTICE"],
    inputs: licenceInputs,
    command: ["pnpm", "regen", "--only", "licence"],
    safe: true,
    stale: (ctx) => licenceStale(ctx.root),
    fix: (ctx) => {
      writeLicence(ctx.root)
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
    name: "changelog",
    check: "changelog",
    writes: [changelogFile],
    whole: [changelogFile],
    inputs: [changelogFile, "package.json"],
    command: ["pnpm", "release", "patch"],
    safe: false,
    reason:
      "a release is a decision: pnpm release patch or pnpm release minor writes the next section from the pull requests merged since the last one",
    stale: (ctx) => changelogFaults(ctx.root).map((why) => ({ file: changelogFile, why })),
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

export const wholeOutputs = generators.flatMap(({ whole = [] }) => whole)
