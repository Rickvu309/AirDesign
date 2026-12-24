import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { requirePinnedNode } from "./node-version.cjs"
import { changeMap, readChangeGraph } from "../test-selection/change-map.mjs"
import { blockProofLine } from "../test-selection/block-proof.mjs"
import { runCheck, stepRunner, stopEveryGroup } from "../check/check.mjs"
import { ciAlsoLine, gateEnd, notRunLine } from "./gate-summary.mjs"
import { checkSteps } from "../check/check-steps.mjs"
import { changedFiles, worktreeFiles } from "../shared/git-files.mjs"
import { fetchMainOnce, stampChecked, workingTree } from "./checked.mjs"
import { blockScopeFor, qualityCardTestIn, testsNamingBlocks } from "./gate-block-scope.mjs"
import { timeMetric } from "../check/metrics.mjs"
import { unrecordedSeconds } from "../timings/spec-seconds.mjs"
import { firstUnitTimings } from "../timings/timings.mjs"
import { importGraph, scriptFolders, scriptTestsReached } from "./reached-script-tests.mjs"
import { importsOf, relatedTestsOf, vitestScopes } from "./related-tests.mjs"
import { pinnedBy } from "./test-reads.mjs"
import {
  readUnitSeconds,
  testFilesByProject,
  unitSecondsFile,
  unitTestFiles,
  unitTestsIn,
} from "../test-selection/unit-test-files.mjs"
import { affectedDistances, loadWorkspace, unitOf } from "ts-packwerk"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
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
  pins = [],
}) => {
  const reach = unitTestsIn(map.unitTests, inventory)
  const reached = new Set(reach.filter((file) => qualityCardTestIn(file, blockScope)))
  const cost = (duration) => secondsPerFile + duration / 2
  const estimate = unrecordedSeconds(seconds)
  const weight = (file) => cost(estimate(file))
  const deferred = new Set(Object.keys(firstTimings).filter((file) => cost(firstTimings[file]) > unitSecondsBudget))
  const mandatory = new Set(
    [...changed, ...ownTests(changed, [...reached]), ...pins].filter(
      (file) => reached.has(file) && !deferred.has(file),
    ),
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

export const ciAlsoRuns = (map, ranUnit, reach, skipped = [], blockProof = undefined) => [
  ...(map.everything ? [`every part, because ${map.because}`] : []),
  ...(reach > ranUnit ? [`${String(reach - ranUnit)} more unit test files the change reaches`] : []),
  ...(map.everything
    ? []
    : Object.entries(partNames)
        .filter(([part]) => map.parts[part])
        .map(([, name]) => name)),
  ...(skipped.length > 0 ? [`the checks the gate does not run: ${skipped.join(", ")}`] : []),
  ...(blockProof === undefined ? [] : [blockProof]),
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

const runGateChecks = async ({ later, run: runStep, all, cheap }) => {
  const choosing = later().then(
    (chosen) => ({ chosen }),
    (error) => ({ error }),
  )
  const first = await runCheck({ chosen: cheap, run: runStep, all })
  const picked = await choosing
  if (picked.error !== undefined) throw picked.error
  const second = await runCheck({ chosen: picked.chosen, run: runStep, all })
  return { failed: [...first.failed, ...second.failed], ranSteps: first.ranSteps && second.ranSteps }
}

class GateFailure extends Error {}

export const runGate = async ({ later, run: runStep, stamp, all = false, cheap = checkSteps.cheapGateStages() }) => {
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
    const { failed, ranSteps } = await runGateChecks({ later, run: runGateStep, all, cheap })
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

const relatedTests = (folderRoot, changed, candidates, inventory) => {
  const files = worktreeFiles(folderRoot)
  return relatedTestsOf({
    changed,
    tests: inventory.filter((file) => candidates.some((candidate) => file.includes(candidate))),
    graph: importsOf(folderRoot, files),
    scopes: vitestScopes(folderRoot, files),
    projects: testFilesByProject(folderRoot),
  })
}

export const selectLocalUnitTests = async ({
  folderRoot = root,
  base,
  changed,
  graph = readChangeGraph(folderRoot),
}) => {
  const loading = changed.length === 0 ? undefined : loadWorkspace(folderRoot)
  const map = changeMap(changed, graph)
  const inventory = unitTestFiles(folderRoot)
  const blockScope = map.everything ? undefined : blockScopeFor(folderRoot, changed)
  const candidates =
    blockScope === undefined
      ? map.unitTests
      : testsNamingBlocks(folderRoot, unitTestsIn(map.unitTests, inventory), blockScope)
  const related =
    candidates === "all" || candidates.length === 0 ? [] : relatedTests(folderRoot, changed, candidates, inventory)
  const workspace = await loading
  const distances = workspace === undefined ? new Map() : affectedDistances(workspace, changed)
  const { files, reach } = testsFor({
    map,
    related,
    inventory,
    changed,
    blockScope,
    pins: pinnedBy(graph.reads ?? {}, changed),
    firstTimings: changed.includes(unitSecondsFile) ? firstUnitTimings(folderRoot, base) : {},
    seconds: related.length > 0 || map.readers.length > 0 ? estimatedSeconds(folderRoot) : {},
    distance: (file) =>
      workspace === undefined
        ? Number.POSITIVE_INFINITY
        : (distances.get(unitOf(workspace, file) ?? "") ?? Number.POSITIVE_INFINITY),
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
  fetchMainOnce(root)
  ownTemp = fs.mkdtempSync(path.join(os.tmpdir(), "gate-"))
  const previousTemp = process.env.TMPDIR
  process.env.TMPDIR = ownTemp
  let left
  let notRun
  let result
  let stamped = false
  const seen = []
  const runSeen = stepRunner({
    limitOf: (name) => checkSteps.stepLimit(name, false),
    foldPass: true,
    onFinish: (step) => {
      const held = step.status !== 0 && !checkSteps.warns(step.name, "")
      seen.push({ ...step, held })
      if (held) return "hold"
    },
  })
  try {
    result = await runGate({
      all: process.argv.includes("--all"),
      run: runSeen,
      later: async () => {
        const base = execFileSync("git", ["merge-base", against, "HEAD"], { cwd: root, encoding: "utf8" }).trim()
        const graph = readChangeGraph(root)
        const changed = changedFiles(root, base, { untracked: true })
        const { map, files: tests, reach } = await selectLocalUnitTests({ folderRoot: root, base, changed, graph })
        left = ciAlsoLine({
          everything: map.everything,
          because: map.because,
          parts: map.everything ? [] : Object.keys(partNames).filter((part) => map.parts[part]),
          moreUnit: Math.max(0, reach - tests.length),
          skipped: checkSteps.skippedByGate(changed),
          blockProof: blockProofLine(root, changed),
        })
        const tracked = new Set(worktreeFiles(root))
        notRun = notRunLine(changed.filter((file) => tracked.has(file)))
        const scripts = Object.assign(
          {},
          ...scriptFolders(tracked).map((folder) => importGraph(root, tracked, folder, /\.mjs$/)),
        )
        const tooling = map.parts.scripts ? scriptTestsReached(changed, scripts, graph.reads).files : []
        const packages = packagesFor(changed)
        console.log(
          `gate: ${String(changed.length)} changed files against ${against}, chosen in ${((Date.now() - started) / 1000).toFixed(1)}s by tooling/test-selection/change-map.mjs, the map ci uses, nearest pack first by ts-packwerk affected: ${String(tests.length)} of the ${String(reach)} unit test files the change reaches, ${String(tooling.length)} script test files, ${packages.length > 0 ? `the build of ${packages.join(", ")} and what depends on them` : "no build, since nothing under apps or packages changed"}`,
        )
        return checkSteps.affectedGateStages({ tests, tooling, packages, changed })
      },
      stamp: () => {
        stampChecked(root, tree)
        stamped = true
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
  const ending = gateEnd({
    stamped,
    failed: result.failed,
    seen,
    metricLine: seconds.line,
    loadLine:
      seconds.over === undefined
        ? undefined
        : `gate load: 1-minute average ${loadAtStart.toFixed(1)} → ${os.loadavg()[0].toFixed(1)} on ${String(os.availableParallelism())} cores`,
    over: seconds.over,
    ciLine: left,
    notRun,
    tree,
  })
  for (const write of ending) {
    const stream = write.stream === "error" ? process.stderr : process.stdout
    stream.write(write.text)
  }
  if (result.failed.length > 0) process.exit(1)
}
