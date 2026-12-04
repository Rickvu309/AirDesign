import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { requirePinnedNode } from "./node-version.cjs"
import { changeMap, readChangeGraph } from "./change-map.mjs"
import { run, runCheck, spawnGroup, stopEveryGroup } from "./check.mjs"
import { checkSteps } from "./check-steps.mjs"
import { stampChecked, workingTree } from "./checked.mjs"
import { blockScopeFor, qualityCardTestIn, testsNamingBlocks } from "./gate-block-scope.mjs"
import { timeMetric } from "./metrics.mjs"
import { unrecordedSeconds } from "./spec-seconds.mjs"
import { firstUnitTimings } from "./timings.mjs"
import { readUnitSeconds, unitSecondsFile, unitTestFiles, unitTestsIn } from "./unit-test-files.mjs"
import { affectedDistances, loadWorkspace, unitOf } from "ts-packwerk"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const prove = ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs"
export const unitSecondsBudget = 15
const secondsPerFile = 1

export const packagesFor = (changed) =>
  [...new Set(changed.flatMap((file) => file.match(/^(?:apps|packages)\/[^/]+(?=\/)/)?.[0] ?? []))].sort()

const stemOf = (file) => file.replace(/(?:\.test)?\.[cm]?[jt]sx?$/, "")

const ownTests = (changed, tests) => {
  const stems = new Set(changed.filter((file) => !/\.test\.[^/]+$/.test(file)).map(stemOf))
  return tests.filter((file) => /\.test\.[^/]+$/.test(file) && stems.has(stemOf(file)))
}

export const testsFor = ({
  map,
  related,
  inventory,
  changed,
  seconds = {},
  firstTimings = {},
  distance = () => 0,
  blockScope,
}) => {
  const reach = unitTestsIn(map.unitTests, inventory)
  const reached = new Set(reach.filter((file) => qualityCardTestIn(file, blockScope)))
  const cost = (duration) => secondsPerFile + duration / 2
  const estimate = unrecordedSeconds(seconds)
  const weight = (file) => cost(estimate(file))
  const deferred = new Set(Object.keys(firstTimings).filter((file) => cost(firstTimings[file]) > unitSecondsBudget))
  const mandatory = new Set(
    [...changed, ...ownTests(changed, [...reached])].filter((file) => reached.has(file) && !deferred.has(file)),
  )
  const readers = new Set(map.readers)
  const candidates = [...new Set([...readers, ...(map.unitTests === "all" ? [] : related)])].filter(
    (file) => reached.has(file) && !mandatory.has(file) && !deferred.has(file) && weight(file) <= unitSecondsBudget,
  )
  const files = [...mandatory]
  let spent = files.reduce((sum, file) => sum + weight(file), 0)
  const ranked = candidates.sort(
    (a, b) =>
      Number(readers.has(b)) - Number(readers.has(a)) ||
      distance(a) - distance(b) ||
      weight(a) - weight(b) ||
      a.localeCompare(b),
  )
  for (const file of ranked) {
    if (spent + weight(file) > unitSecondsBudget) continue
    files.push(file)
    spent += weight(file)
  }
  return { files: files.toSorted(), reach: reach.length }
}

const partNames = {
  scripts: "every script test and the site build",
  design: "the design scans (2 jobs)",
  browser: "the browser tests (4 jobs)",
  journeys: "the journeys",
  pdf: "the PDF check",
  "model-check": "the model check",
}

export const ciAlsoRuns = (map, ranUnit, reach) => [
  ...(map.everything ? [`every part, because ${map.because}`] : []),
  ...(reach > ranUnit ? [`${String(reach - ranUnit)} more unit test files the change reaches`] : []),
  ...(map.everything
    ? []
    : Object.entries(partNames)
        .filter(([part]) => map.parts[part])
        .map(([, name]) => name)),
]

export const recordedSeconds = (folder) => {
  const seconds = {}
  const cache = path.join(folder, "node_modules/.vite/vitest")
  if (!fs.existsSync(cache)) return seconds
  for (const entry of fs.readdirSync(cache)) {
    const file = path.join(cache, entry, "results.json")
    if (!fs.existsSync(file)) continue
    try {
      for (const project of Object.values(JSON.parse(fs.readFileSync(file, "utf8")).projects ?? {}))
        for (const [test, result] of Object.entries(project.files ?? {}))
          if (typeof result?.duration === "number") seconds[test] = Math.max(seconds[test] ?? 0, result.duration / 1000)
    } catch {}
  }
  return seconds
}

export const estimatedSeconds = (folder) => ({ ...readUnitSeconds(folder), ...recordedSeconds(folder) })

const runGateChecks = async ({ later, run: runStep, all, cheap, report }) => {
  const choosing = later().then(
    (chosen) => ({ chosen }),
    (error) => ({ error }),
  )
  const first = await runCheck({ chosen: cheap, run: runStep, all })
  const picked = await choosing
  if (picked.error !== undefined) throw picked.error
  try {
    await report()
  } catch (error) {
    console.error(`affected report incomplete: ${error.message}`)
  }
  const second = await runCheck({ chosen: picked.chosen, run: runStep, all })
  return { failed: [...first.failed, ...second.failed], ranSteps: first.ranSteps && second.ranSteps }
}

class GateFailure extends Error {}

export const runGate = async ({
  later,
  run: runStep,
  stamp,
  all = false,
  cheap = checkSteps.cheapGateStages(),
  report = async () => {},
}) => {
  const failedAlone = []
  const runGateStep = async (step) => {
    const status = await runStep(step)
    if (status !== 0 && checkSteps.rerunsAlone(step[0])) failedAlone.push(step[0])
    else if (!all && status !== 0 && (status === "hung" || !checkSteps.warns(step[0], ""))) {
      throw new GateFailure(step[0])
    }
    return status
  }
  try {
    const { failed, ranSteps } = await runGateChecks({ later, run: runGateStep, all, cheap, report })
    if (checkSteps.stampable(failed, ranSteps)) stamp()
    return { failed, ranSteps }
  } catch (error) {
    if (!(error instanceof GateFailure)) throw error
    return { failed: [...failedAlone, error.message], ranSteps: false }
  }
}

const killTagged = (entry) => {
  let killed = 0
  for (const name of fs.readdirSync("/proc")) {
    const pid = Number(name)
    if (!Number.isInteger(pid) || pid === process.pid) continue
    try {
      if (fs.readFileSync(`/proc/${pid}/environ`, "latin1").split("\0").includes(entry)) {
        process.kill(pid, "SIGKILL")
        killed += 1
      }
    } catch {}
  }
  return killed
}

const stopGate = (token) => {
  stopEveryGroup("SIGTERM")
  if (process.platform === "linux" && fs.existsSync("/proc")) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)
    while (killTagged(`${token}=1`) > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
  }
  stopEveryGroup()
}

const node = async (args, cwd = root) => {
  const child = spawnGroup("plan", process.execPath, args, { cwd, stdio: ["ignore", "pipe", "pipe"] })
  let stdout = ""
  let stderr = ""
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    stdout += chunk
  })
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk
  })
  const [status, signal] = await once(child, "close")
  if (status !== 0) throw new Error(`${args[0]} stopped with ${signal ?? status}: ${stderr.trim()}`)
  return stdout
}

const relatedTests = async (base, folder, unitFolders, cwd = root) => {
  const listed = path.join(folder, "related.json")
  await node(
    ["node_modules/vitest/vitest.mjs", "list", "--filesOnly", `--json=${listed}`, "--changed", base, ...unitFolders],
    cwd,
  )
  return [...new Set(JSON.parse(fs.readFileSync(listed, "utf8")).map((entry) => path.relative(cwd, entry.file)))]
}

export const selectLocalUnitTests = async ({
  folderRoot = root,
  base,
  changed,
  tempDir,
  graph = readChangeGraph(folderRoot),
}) => {
  const map = changeMap(changed, graph)
  const inventory = unitTestFiles(folderRoot)
  const blockScope = map.everything ? undefined : blockScopeFor(folderRoot, changed)
  const candidates =
    blockScope === undefined
      ? map.unitTests
      : testsNamingBlocks(folderRoot, unitTestsIn(map.unitTests, inventory), blockScope)
  const related =
    candidates === "all" || candidates.length === 0 ? [] : await relatedTests(base, tempDir, candidates, folderRoot)
  const workspace = await loadWorkspace(folderRoot)
  const distances = affectedDistances(workspace, changed)
  const { files, reach } = testsFor({
    map,
    related,
    inventory,
    changed,
    blockScope,
    firstTimings: changed.includes(unitSecondsFile) ? firstUnitTimings(folderRoot, base) : {},
    seconds: related.length > 0 || map.readers.length > 0 ? estimatedSeconds(folderRoot) : {},
    distance: (file) => distances.get(unitOf(workspace, file) ?? "") ?? Number.POSITIVE_INFINITY,
  })
  return { map, blockScope, related, files, reach }
}

export function refuseUndefinedFolder(folder) {
  if (fs.statSync(path.join(folder, "undefined"), { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error("Remove the top-level undefined/ folder and write evidence to a run directory.")
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  requirePinnedNode()
  try {
    refuseUndefinedFolder(root)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
  const token = `AIRDESIGN_GATE_RUN_${randomUUID().replaceAll("-", "")}`
  process.env[token] = "1"
  const started = Date.now()
  const loadAtStart = os.loadavg()[0]
  const at = process.argv.indexOf("--base")
  const against = at === -1 ? "origin/main" : process.argv[at + 1]
  let ownTemp
  process.on("exit", (code) => {
    if (code === 0) stopEveryGroup()
    else stopGate(token)
    if (ownTemp !== undefined) fs.rmSync(ownTemp, { recursive: true, force: true })
  })
  let interrupted = false
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => {
      if (interrupted) return
      interrupted = true
      fs.writeSync(2, `\ngate stopped by ${signal}\n`)
      process.exit(128 + os.constants.signals[signal])
    })
  }
  const tree = workingTree(root)
  ownTemp = fs.mkdtempSync(path.join(os.tmpdir(), "gate-"))
  const previousTemp = process.env.TMPDIR
  process.env.TMPDIR = ownTemp
  let left
  let result
  let selection
  try {
    result = await runGate({
      all: process.argv.includes("--all"),
      run,
      later: async () => {
        const base = execFileSync("git", ["merge-base", against, "HEAD"], { cwd: root, encoding: "utf8" }).trim()
        const graph = readChangeGraph(root)
        const reads = path.join(ownTemp, "reads.json")
        fs.writeFileSync(reads, JSON.stringify(graph.reads))
        const plan = JSON.parse(await node([prove, "prove", "--plan", "--base", against, "--reads", reads]))
        const {
          map,
          blockScope,
          related,
          files: tests,
          reach,
        } = await selectLocalUnitTests({ folderRoot: root, base, changed: plan.changed, tempDir: ownTemp, graph })
        left = ciAlsoRuns(map, tests.length, reach)
        const tooling = map.parts.scripts ? (plan.steps.find((step) => step.kind === "script-tests")?.files ?? []) : []
        const packages = packagesFor(plan.changed)
        console.log(
          `gate: ${String(plan.changed.length)} changed files against ${against}, chosen in ${((Date.now() - started) / 1000).toFixed(1)}s by scripts/change-map.mjs, the map ci uses, nearest pack first by ts-packwerk affected: ${String(tests.length)} of the ${String(reach)} unit test files the change reaches, ${String(tooling.length)} script test files, ${packages.length > 0 ? `the build of ${packages.join(", ")} and what depends on them` : "no build, since nothing under apps or packages changed"}`,
        )
        selection = { base, plan, related, tests, tooling, scopedUnitTests: blockScope && map.unitTests }
        return checkSteps.affectedGateStages({ tests, tooling, packages })
      },
      report: async () => {
        const started = performance.now()
        const { affectedReport } = await import("./affected-report.mjs")
        const { base, ...gate } = selection
        const report = await affectedReport({ root, base, gate })
        const folder = path.resolve(
          root,
          execFileSync("git", ["rev-parse", "--git-common-dir"], { cwd: root, encoding: "utf8" }).trim(),
          "airdesign-checked",
        )
        fs.mkdirSync(folder, { recursive: true })
        fs.writeFileSync(path.join(folder, `${tree}.affected-report.json`), `${JSON.stringify(report)}\n`)
        console.log(
          `affected report: possible unit reach ${report.unit.files?.length ?? "unknown (all)"}, gate plans ${gate.tests.length}, outside gate ${report.unit.leftOut?.length ?? "unknown"}; recorded left-out seconds ${report.unit.seconds?.leftOut.seconds.toFixed(3) ?? "unknown"} (${report.unit.seconds?.leftOut.missing ?? "unknown"} files untimed)`,
        )
        console.log(
          `affected report: added ${((performance.now() - started) / 1000).toFixed(3)}s; browser and design computed only on ci; ${report.complete ? "complete" : "incomplete"}`,
        )
      },
      stamp: () => {
        stampChecked(root, tree)
        console.log(`gate passed ${tree.slice(0, 8)}: a commit with exactly these files may be pushed`)
        console.log("Run pnpm sweep to list cleanup candidates.")
      },
    })
  } catch (error) {
    console.error(`the gate could not plan what to run: ${error.message}`)
    result = { failed: ["plan"] }
  } finally {
    if (previousTemp === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = previousTemp
  }
  const seconds = timeMetric(root, "gate-duration", started)
  console.log(seconds.line)
  if (seconds.over !== undefined) {
    console.log(
      `gate load: 1-minute average ${loadAtStart.toFixed(1)} → ${os.loadavg()[0].toFixed(1)} on ${String(os.availableParallelism())} cores`,
    )
    console.error(seconds.over)
  }
  if (left !== undefined)
    console.log(left.length === 0 ? "CI will also run: nothing more" : `CI will also run: ${left.join(", ")}`)
  if (result.failed.length > 0) {
    console.error(`failed: ${result.failed.join(", ")}`)
    process.exit(1)
  }
}
