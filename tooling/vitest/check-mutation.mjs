import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { changeMap, readChangeGraph } from "../test-selection/change-map.mjs"
import { fromLoad } from "./mutation-from-load.mjs"
import {
  nobodyNames,
  nothingPlanted,
  outOfTime,
  plantedLines,
  pullRequestSeconds,
  scoreOf,
  survivorCount,
  totalLine,
  unplanted,
  untested,
} from "./mutation-says.mjs"
import { streamVariable } from "./mutation-stream.mjs"
import { namingTests } from "./mutation-tests-chosen.mjs"
import { runMutantsWithin } from "./mutation-within.mjs"
import { readUnitSeconds, unitTestFiles, unitTestsIn } from "../test-selection/unit-test-files.mjs"

const self = fileURLToPath(import.meta.url)
const root = path.resolve(path.dirname(self), "..", "..")
export const coveredFolders = ["packages/doom/src", "packages/live/src"]
export const mutationTestsVariable = "AIRDESIGN_MUTATION_TESTS"
export const scorePrefix = "mutation-score "
const workers = Math.max(1, Math.min(8, os.availableParallelism()))
const tsconfigStrykerCannotParseWithTypescript7 = "no-tsconfig-to-rewrite.json"
const mutationConfig = "tooling/vitest/mutation.vitest.config.mts"
const tempDir = ".stryker-tmp"
const changedFlag = "--changed-from"
const ratchetFlag = "--ratchet"
const recordFlag = "--record"
const sourceName = /\.tsx?$/
const testNames = /\.(?:test|spec)\.tsx?$|\.d\.ts$/
const testSupport = (file) => file.includes("/testing/")

export const covered = (file, folders = coveredFolders) =>
  folders.some((folder) => file.startsWith(`${folder}/`)) &&
  sourceName.test(file) &&
  !testNames.test(file) &&
  !testSupport(file)

export const changedSources = (nameStatus, folders = coveredFolders) =>
  nameStatus.split("\n").flatMap((row) => {
    const [status, file] = row.split("\t")
    return status !== "D" && file !== undefined && covered(file, folders) ? [file] : []
  })

const reExport = /export\s+(?:type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s+from\s+["'][^"']+["']\s*;?/g

export const holdsNoCode = (source) => source.replace(reExport, "").trim() === ""

export const linkedPaths = (stagedFiles) =>
  stagedFiles.split("\n").flatMap((row) => {
    const [mode] = row.split(" ")
    const file = row.split("\t")[1]
    return mode === "120000" && file !== undefined ? [`/${file}`] : []
  })

export const linkedPathsIn = (cwd) =>
  linkedPaths(execFileSync("git", ["ls-files", "-s"], { cwd, encoding: "utf8", maxBuffer: 64 * 2 ** 20 }))

export const addedRanges = (diff) => {
  const ranges = new Map()
  let file
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      file = line === "+++ /dev/null" ? undefined : line.slice(6)
      continue
    }
    const at = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line)
    if (at === null || file === undefined) continue
    const count = at[2] === undefined ? 1 : Number(at[2])
    if (count === 0) continue
    const start = Number(at[1])
    ranges.set(file, [...(ranges.get(file) ?? []), `${file}:${start}-${start + count - 1}`])
  }
  return ranges
}

const packageOf = (file) => /^(?:packages|apps)\/[^/]+\//.exec(file)?.[0]

export const testsFor = (files, { unitTests }, allTests) => {
  const owners = [...new Set(files.map(packageOf))]
  return unitTestsIn(unitTests, allTests)
    .filter((test) => owners.some((owner) => test.startsWith(owner)))
    .sort()
}

const selectTests = (files) => testsFor(files, changeMap(files, readChangeGraph(root)), unitTestFiles(root))

const streamPlugin = path.join(path.dirname(self), "mutation-stream.mjs")

export const strykerOptions = ({ mutate, configFile, linked, concurrency = workers, stream = false }) => ({
  mutate,
  plugins: ["@stryker-mutator/vitest-runner", ...(stream ? [streamPlugin] : [])],
  testRunner: "vitest",
  vitest: { configFile, related: false },
  coverageAnalysis: "perTest",
  ignoreStatic: false,
  warnings: { slow: false },
  dryRunTimeoutMinutes: 20,
  concurrency,
  reporters: ["progress-append-only", ...(stream ? ["airdesign-stream"] : [])],
  logLevel: "warn",
  tsconfigFile: tsconfigStrykerCannotParseWithTypescript7,
  tempDirName: tempDir,
  ignorePatterns: linked,
  cleanTempDir: false,
  incremental: false,
  allowEmpty: false,
})

const sandboxesIn = (cwd) => {
  const folder = path.join(cwd, tempDir)
  return fs.existsSync(folder) ? fs.readdirSync(folder).map((name) => path.join(folder, name)) : []
}

export const runMutants = async ({
  mutate,
  tests,
  cwd = root,
  configFile = mutationConfig,
  concurrency,
  stream = false,
}) => {
  const { Stryker } = await import("@stryker-mutator/core")
  const was = process.cwd()
  const before = new Set(sandboxesIn(cwd))
  process.chdir(cwd)
  process.env[mutationTestsVariable] = JSON.stringify(tests)
  try {
    const linked = linkedPathsIn(cwd)
    const mutants = await new Stryker(
      strykerOptions({
        mutate,
        configFile,
        linked,
        concurrency,
        stream: stream && process.env[streamVariable] !== undefined,
      }),
    ).runMutationTest()
    const sandbox = sandboxesIn(cwd).find((folder) => !before.has(folder))
    const checked =
      sandbox === undefined
        ? mutants
        : await fromLoad({
            sandbox,
            mutants,
            configFile,
            concurrency: concurrency ?? workers,
            testsVariable: mutationTestsVariable,
          })
    return checked.map((mutant) => ({ ...mutant, fileName: path.relative(cwd, mutant.fileName) }))
  } finally {
    process.chdir(was)
    for (const folder of sandboxesIn(cwd).filter((each) => !before.has(each)))
      fs.rmSync(folder, { recursive: true, force: true })
  }
}

const workspace = ({
  cwd = root,
  folders = coveredFolders,
  select = selectTests,
  configFile = mutationConfig,
  concurrency,
  seconds = cwd === root ? readUnitSeconds(root) : {},
  within = pullRequestSeconds,
  say = (line) => console.log(line),
} = {}) => ({
  cwd,
  folders,
  select,
  seconds,
  within,
  say,
  git: (args) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 2 ** 20 }),
  read: (file) => fs.readFileSync(path.join(cwd, file), "utf8"),
  mutants: (mutate, tests) => runMutants({ mutate, tests, cwd, configFile, concurrency }),
  mutantsWithin: (mutate, tests, within) =>
    runMutantsWithin({ mutate, tests, cwd, configFile, concurrency: concurrency ?? workers, seconds: within }),
})

export const missingFolders = (at) => {
  const missing = at.folders.filter((folder) => !fs.existsSync(path.join(at.cwd, folder)))
  return missing.length === 0
    ? undefined
    : `${missing.join(" ")} is gone, so mutation would plant nothing there. Name the core's folders as they are now in coveredFolders in tooling/vitest/check-mutation.mjs.`
}

const changedCode = (at, range) =>
  changedSources(at.git(["diff", "--name-status", "--no-renames", range]), at.folders).filter(
    (file) => !holdsNoCode(at.read(file)),
  )

const relativeImport = /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g

export const importedFiles = (test, text) =>
  [...text.matchAll(relativeImport)].map(([, specifier]) => {
    const file = path.posix.join(path.posix.dirname(test), specifier)
    return /\.[cm]?[jt]sx?$/.test(file) ? file.replace(/\.js$/, ".ts") : `${file}.ts`
  })

const ratchetFiles = (at, base, metrics) => {
  const changedTests = at
    .git(["diff", "--name-status", "--no-renames", `${base}..HEAD`])
    .split("\n")
    .map((row) => row.split("\t"))
    .filter(
      ([, file]) =>
        file !== undefined && testNames.test(file) && at.folders.some((folder) => file.startsWith(`${folder}/`)),
    )
  const tested = changedTests.flatMap(([status, test]) =>
    importedFiles(test, status === "D" ? at.git(["show", `${base}:${test}`]) : at.read(test)),
  )
  const recordedTested = tested.filter(
    (file) => recorded(metrics, file) !== undefined && fs.existsSync(path.join(at.cwd, file)),
  )
  return [...new Set([...changedCode(at, `${base}..HEAD`), ...recordedTested])]
}

const noTestsFound = /no tests (?:were|was) (?:found|executed)|failed to find test/i

const planted = async (at, files, mutate) => {
  const tests = at.select(files)
  if (tests.length === 0) return { fault: nothingPlanted(files) }
  at.say(`mutating ${files.join(" ")} under ${tests.length} test files`)
  try {
    return { mutants: await at.mutants(mutate, tests) }
  } catch (error) {
    if (noTestsFound.test(String(error?.message ?? error))) return { fault: nothingPlanted(files) }
    throw error
  }
}

const report = (at, mutants) => {
  for (const line of plantedLines(mutants, at.read)) at.say(line)
  at.say(totalLine(mutants))
}

export const reportChanged = async (base, options) => {
  const at = workspace(options)
  const missing = missingFolders(at)
  if (missing !== undefined) {
    at.say(missing)
    return 1
  }
  const files = changedCode(at, `${base}...HEAD`)
  if (files.length === 0) {
    at.say(`No source in ${at.folders.join(" or ")} changed since ${base}, so there is nothing to mutate.`)
    return 0
  }
  const ranges = addedRanges(at.git(["diff", "-U0", "--no-color", "--no-renames", `${base}...HEAD`, "--", ...files]))
  const started = Date.now()
  const tests = at.select(files)
  if (tests.length === 0) {
    at.say(nothingPlanted(files))
    return 1
  }
  const { names, named, chosen } = namingTests({ files, tests, read: at.read, seconds: at.seconds })
  if (chosen.length === 0) {
    at.say(nobodyNames(files, names))
    return 1
  }
  at.say(
    `mutating ${files.join(" ")} under ${chosen.length} of the ${tests.length} test files in its package: ${named > chosen.length ? `the ${chosen.length} that best name` : "those that name"} what the changed files export`,
  )
  let run
  try {
    run = await at.mutantsWithin(
      files.flatMap((file) => ranges.get(file) ?? []),
      chosen,
      at.within,
    )
  } catch (error) {
    if (noTestsFound.test(String(error?.message ?? error))) {
      at.say(nothingPlanted(files))
      return 1
    }
    throw error
  }
  const { mutants, planned, stopped } = run
  report(at, mutants)
  if (stopped && (planned === undefined || mutants.length === 0)) {
    at.say(outOfTime(files))
    return 1
  }
  if (stopped)
    at.say(
      unplanted({
        tested: mutants.length,
        planned: planned.length,
        files,
        skipped: files.filter((file) => planned.includes(file) && !mutants.some((mutant) => mutant.fileName === file)),
      }),
    )
  else if (mutants.length > 0 && scoreOf(mutants) === 0) {
    at.say(untested(files, chosen.length))
    return 1
  }
  if (!stopped && mutants.length === 0)
    at.say("The changed lines hold nothing Stryker can change, such as types, imports or removed lines.")
  at.say(`seconds ${Math.round((Date.now() - started) / 1000)}`)
  return 0
}

export const recorded = (metrics, file) => metrics[`${scorePrefix}${file}`]?.now

const scoresByFile = (files, mutants) =>
  Object.fromEntries(files.map((file) => [file, scoreOf(mutants.filter((mutant) => mutant.fileName === file))]))

export const ratchetLines = ({ files, scores, metrics }) =>
  files.map((file) => {
    const now = scores[file]
    const before = recorded(metrics, file)
    if (now === undefined) return { file, line: `${file}: no mutant to score` }
    if (before === undefined)
      return {
        file,
        line: `${file}: score ${now}%, no record yet. Record it with pnpm check:mutation --record ${file}`,
      }
    if (now < before) return { file, below: true, line: `${file}: score ${now}% is below its record of ${before}%` }
    if (now > before)
      return {
        file,
        line: `${file}: score ${now}%, above its record of ${before}%. Raise it with pnpm check:mutation --record ${file}`,
      }
    return { file, line: `${file}: score ${now}%, at its record` }
  })

export const ratchetVerdict = ({ below, headSurvivors, baseSurvivors }) => {
  if (below.length === 0) return { fails: false, line: "every changed core file is at or above its record" }
  if (headSurvivors <= baseSurvivors)
    return {
      fails: false,
      line: `${below.join(" ")} fell below its record, yet the changed files hold ${headSurvivors} surviving mutants against ${baseSurvivors} on the parent: code moved between files or the record is stale, and no test got weaker`,
    }
  return {
    fails: true,
    line: `${below.join(" ")} fell below its record, and the changed files hold ${headSurvivors} surviving mutants against ${baseSurvivors} on the parent. A test got weaker or new code came without one: write a test that kills each survivor listed above.`,
  }
}

export const fellReport = ({ rows, verdict, survivors, files }) => [
  ...rows.filter((row) => row.below).map((row) => row.line),
  verdict.line,
  "",
  ...survivors,
  "",
  `Reproduce the score with: pnpm check:mutation ${files.join(" ")}`,
]

const onBase = async (at, base, files, run) => {
  const owners = [...new Set(files.map(packageOf))]
  const changed = at
    .git(["diff", "--name-status", "--no-renames", base, "HEAD", "--", ...owners])
    .split("\n")
    .filter((row) => row !== "")
    .map((row) => row.split("\t"))
  const pathsWith = (test) => changed.filter(([status]) => test(status)).map(([, file]) => file)
  const kept = pathsWith((status) => status !== "A")
  try {
    for (const file of pathsWith((status) => status === "A")) fs.rmSync(path.join(at.cwd, file), { force: true })
    if (kept.length > 0) at.git(["restore", `--source=${base}`, "--worktree", "--", ...kept])
    return await run(files.filter((file) => fs.existsSync(path.join(at.cwd, file))))
  } finally {
    for (const file of pathsWith((status) => status === "D")) fs.rmSync(path.join(at.cwd, file), { force: true })
    const back = pathsWith((status) => status !== "D")
    if (back.length > 0) at.git(["restore", "--source=HEAD", "--worktree", "--", ...back])
  }
}

const readMetrics = (at) => JSON.parse(at.read("metrics.json"))

export const ratchet = async (base, options) => {
  const at = workspace(options)
  const missing = missingFolders(at)
  if (missing !== undefined) {
    at.say(missing)
    return 1
  }
  const metrics = readMetrics(at)
  const files = ratchetFiles(at, base, metrics)
  const held = files.filter((file) => recorded(metrics, file) !== undefined)
  if (held.length === 0) {
    at.say(
      `No core file with a recorded score changed since ${base}, nor a test of one, so no score moves. Record one with pnpm check:mutation --record <file>.`,
    )
    return 0
  }
  const started = Date.now()
  const head = await planted(at, held, held)
  if (head.fault !== undefined) {
    at.say(head.fault)
    if (process.env.MUTATION_SCORE_REPORT) fs.writeFileSync(process.env.MUTATION_SCORE_REPORT, `${head.fault}\n`)
    return 1
  }
  report(at, head.mutants)
  const rows = ratchetLines({ files: held, scores: scoresByFile(held, head.mutants), metrics })
  const below = rows.filter((row) => row.below).map((row) => row.file)
  const survivorsOf = async (there) =>
    there.length === 0 ? 0 : survivorCount((await planted(at, there, there)).mutants ?? [])
  const headSurvivors =
    below.length === 0 || held.length === files.length ? survivorCount(head.mutants) : await survivorsOf(files)
  const baseSurvivors = below.length === 0 ? 0 : await onBase(at, base, files, survivorsOf)
  const verdict = ratchetVerdict({ below, headSurvivors, baseSurvivors })
  const lines = [...rows.map((row) => row.line), verdict.line, `seconds ${Math.round((Date.now() - started) / 1000)}`]
  for (const line of lines) at.say(line)
  if (verdict.fails && process.env.MUTATION_SCORE_REPORT)
    fs.writeFileSync(
      process.env.MUTATION_SCORE_REPORT,
      `${fellReport({
        rows,
        verdict,
        survivors: plantedLines(
          head.mutants.filter((mutant) => below.includes(mutant.fileName)),
          at.read,
        ),
        files: held,
      }).join("\n")}\n`,
    )
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `${["## mutation score", "", ...lines, "", ...plantedLines(head.mutants, at.read)].map((line) => (line === "" || line.startsWith("#") ? line : `- ${line}`)).join("\n")}\n`,
    )
  return verdict.fails ? 1 : 0
}

export const raisedRecords = (metrics, scores) => {
  const next = { ...metrics }
  const said = []
  for (const [file, now] of Object.entries(scores)) {
    const name = `${scorePrefix}${file}`
    const before = metrics[name]?.now
    if (now === undefined) said.push(`${file}: no mutant to score, nothing recorded`)
    else if (before !== undefined && now <= before) said.push(`${file}: score ${now}%, its record stays ${before}%`)
    else {
      next[name] = { now, goal: 100, better: "higher" }
      said.push(`${file}: recorded ${now}%${before === undefined ? "" : `, was ${before}%`}`)
    }
  }
  return { metrics: next, said }
}

const reportTargets = async (targets, record, options) => {
  const at = workspace(options)
  const named = targets.length > 0 ? targets : at.folders
  const folder = (target) => fs.statSync(path.join(at.cwd, target)).isDirectory()
  const sources = named.flatMap((target) =>
    folder(target)
      ? at
          .git(["ls-files", target])
          .split("\n")
          .filter((file) => covered(file, [target]))
      : [target],
  )
  const { mutants, fault } = await planted(at, sources, [
    ...named.map((target) => (folder(target) ? `${target}/**/*.ts` : target)),
    "!**/*.test.ts",
  ])
  if (fault !== undefined || mutants.length === 0) {
    at.say(fault ?? "Nothing to mutate there. Name a source file or a package folder, not a test.")
    return 1
  }
  report(at, mutants)
  if (!record) return 0
  const { metrics, said } = raisedRecords(
    readMetrics(at),
    scoresByFile(
      sources.filter((file) => covered(file, at.folders)),
      mutants,
    ),
  )
  fs.writeFileSync(path.join(at.cwd, "metrics.json"), `${JSON.stringify(metrics, null, 2)}\n`)
  for (const line of said) at.say(line)
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const [first, ...rest] = process.argv.slice(2)
  if ((first === changedFlag || first === ratchetFlag) && rest[0] === undefined) {
    console.error(`${first} needs a base commit.`)
    process.exit(1)
  }
  process.exit(
    first === changedFlag
      ? await reportChanged(rest[0])
      : first === ratchetFlag
        ? await ratchet(rest[0])
        : await reportTargets(first === recordFlag ? rest : process.argv.slice(2), first === recordFlag),
  )
}
