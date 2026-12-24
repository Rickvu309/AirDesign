import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { designScans, editorSpeedSpec } from "../test-selection/browser-change-map.mjs"
import { smallLaneCommand } from "./machine-lock.mjs"
import { readSpecSeconds, specFiles, specFolder, weightedShares } from "../timings/spec-seconds.mjs"
import { readUnitSeconds, unitTestFiles, unitTestsIn } from "../test-selection/unit-test-files.mjs"
import { partsOf, validate } from "./validate-steps.mjs"
import { reachesWebBuild } from "../ci/bundle-budgets/bundle-budgets.mjs"
import { readsChange } from "../source-checks/dead/roles.mjs"

export const specCache = path.join(os.homedir(), ".cache", "airdesign", "spec-results")
export { designScans }
export const onCi = (env) => env.CI === "true" || env.CI === "1"
export const designShardVariable = "AIRDESIGN_DESIGN_SHARD"
export const unitShardVariable = "AIRDESIGN_UNIT_SHARD"
export const statesPerDesignShard = 400
export const designShardCount = (states) => Math.max(1, Math.ceil(states / statesPerDesignShard))

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const exceptDesignScans = designScans.map((file) => path.basename(file).replaceAll(".", "\\.")).join("|")

export const browserShares = (folder, total) =>
  weightedShares({
    keys: specFiles(folder).filter((name) => !designScans.includes(`${specFolder}/${name}`)),
    seconds: readSpecSeconds(folder).seconds,
    total,
    serialKey: editorSpeedSpec,
  })

const specPattern = (file) => `${file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`

const browserShare = (shard) => {
  const share = browserShares(root, shard.total).shares[shard.current - 1]
  if (share.length === 0)
    throw new Error(`browser shard ${shard.current}/${shard.total} has no spec file. Use fewer shards.`)
  return share.map((name) => specPattern(`${specFolder}/${name}`))
}

const speedSpec = specPattern(`${specFolder}/${editorSpeedSpec}`)

const browserArgs = (part, shard, { browserSpecs = "all" }) => {
  if (part === "design") return designScans
  if (part !== "browser") return []
  const selected =
    browserSpecs !== "all" && browserSpecs.length > 0
      ? browserSpecs.map(specPattern)
      : shard === undefined
        ? ["--grep-invert", exceptDesignScans]
        : browserShare(shard)
  return selected.includes(speedSpec) || selected[0] === "--grep-invert" ? ["--workers=1", ...selected] : selected
}

const metricsShardEnv = (part, shard) =>
  part === "source" && shard !== undefined ? { [unitShardVariable]: `${shard.current}/${shard.total}` } : undefined

const designShardEnv = (part, shard) =>
  part === "design" && shard !== undefined ? { [designShardVariable]: `${shard.current}/${shard.total}` } : undefined

const listOf = (value) => {
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) && parsed.every((entry) => typeof entry === "string" && entry !== "") ? parsed : "all"
  } catch {
    return "all"
  }
}

export const changesFrom = (env) => ({
  unitTests: listOf(env.AIRDESIGN_UNIT_TESTS ?? ""),
  browserSpecs: listOf(env.AIRDESIGN_BROWSER_SPECS ?? ""),
  modelCheck: env.AIRDESIGN_MODEL_CHECK !== "false",
  modelSpecs: listOf(env.AIRDESIGN_MODEL_SPECS ?? ""),
})

export const everyChange = { unitTests: "all", modelCheck: true, modelSpecs: "all", browserSpecs: "all" }

export const unitPart = (files, { current, total }, seconds = readUnitSeconds(root)) =>
  weightedShares({ keys: files, seconds, total }).shares[current - 1]

const changedUnitTests = ({ unitTests }, step, shard) => {
  if (unitTests === "all" && shard === undefined) return step
  const reached = unitTests === "all" ? unitTestFiles(root) : unitTestsIn(unitTests)
  const files = shard === undefined ? reached : unitPart(reached, shard)
  if (files.length === 0) return undefined
  const [name, command, args, ...env] = step
  return [name, command, [...args, ...files], ...env]
}

const changedSpecs = ({ modelCheck, modelSpecs = "all" }, step) => {
  if (!modelCheck) return undefined
  if (modelSpecs === "all") return step
  if (modelSpecs.length === 0) return undefined
  const [name, command, args, ...env] = step
  return [name, command, [...args, ...modelSpecs], ...env]
}

const gateTests = ({ tests }, [name, command, , env]) =>
  tests?.length
    ? [name, ...smallLaneCommand(command, ["tooling/test-selection/selected-unit-tests.mjs", "2", ...tests]), env]
    : undefined

const gateTooling = ({ tooling }, [name]) =>
  tooling?.length ? [name, "node", ["tooling/vitest/tooling-tests.mjs", ...tooling]] : undefined

const stormReaches = ["packages/doom", "packages/live", "packages/taste"]

const drawingReaches = ["packages/doom", "packages/taste"]

const gateDrawings = ({ packages }, [name, command]) =>
  packages?.some((folder) => drawingReaches.includes(folder)) ? [name, "node", ["tooling/skiair/gate.mjs"]] : undefined

const gateStorm = ({ packages }, [name, command, args]) =>
  packages?.some((folder) => stormReaches.includes(folder)) ? [name, command, args] : undefined

export const bundleBudgetsStep = ["bundle-budgets", "node", ["tooling/ci/bundle-budgets/bundle-budgets.mjs"]]

const rootManifests = new Set(["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"])

const gateBuild = ({ packages = [], changed = [] }, step) => {
  const built = changed.some((file) => rootManifests.has(file)) ? [...new Set([...packages, "apps/web"])] : packages
  const build = buildStep({ packages: built }, step)
  if (build === undefined || !reachesWebBuild(root, built)) return build
  return [build, bundleBudgetsStep]
}

const buildStep = ({ packages }, [name, command]) =>
  packages?.length
    ? [
        name,
        command,
        [
          "--workspace-concurrency=1",
          ...packages.flatMap((folder) => ["--filter", `...{./${folder}}`]),
          "--filter",
          "!@airdesign/site",
          "-r",
          "--if-present",
          "run",
          "build",
        ],
      ]
    : undefined

const rows = [
  {
    name: "format",
    kind: "rule",
    command: "pnpm",
    args: ["exec", "oxfmt", "--check"],
    preflight: true,
    gate: { order: 2 },
    failureHint: "Run pnpm exec oxfmt <files> and commit again.",
  },
  {
    name: "lint",
    kind: "rule",
    command: "pnpm",
    args: ["lint"],
    preflight: true,
    gate: { order: 3 },
    showOnSuccess: true,
  },
  {
    name: "copy-in-tests",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/copy-literals.mjs"],
    gate: { order: 18 },
  },
  {
    name: "test-imports",
    kind: "rule",
    command: "node",
    args: ["tooling/ci/browser-imports.mjs"],
    part: "all",
    preflight: true,
    gate: { order: 1 },
  },
  { name: "dead-code", kind: "rule", command: "pnpm", args: ["dead-code", "--check"], beforePush: readsChange },
  { name: "dead-copy", kind: "rule", command: "pnpm", args: ["dead-code", "--copy"] },
  { name: "actionlint", kind: "rule", command: "node", args: ["tooling/ci/actionlint.mjs"], gate: { order: 17 } },
  {
    name: "unit-tests",
    kind: "tests",
    command: "node",
    args: ["node_modules/vitest/vitest.mjs", "run"],
    env: { AIRDESIGN_SPEC_CACHE: specCache },
    sharded: true,
    gate: { order: 2, select: gateTests },
    narrow: changedUnitTests,
    localLimit: 720,
    judgedOnCi: true,
    rerunAlone: true,
  },
  {
    name: "script-tests",
    kind: "tests",
    command: "pnpm",
    args: ["test:tooling"],
    part: "scripts",
    gate: { order: 3, select: gateTooling },
  },
  {
    name: "storm",
    kind: "tests",
    command: "node",
    args: ["tooling/storm/storm.mjs"],
    gate: { order: 4, select: gateStorm },
  },
  {
    name: "same-drawings",
    kind: "tests",
    command: "pnpm",
    args: ["skiair:all"],
    gate: { order: 5, select: gateDrawings },
    showOnSuccess: true,
  },
  {
    name: "lint-rules",
    kind: "rule",
    command: "node",
    args: ["tooling/rules/bug-rule.mjs"],
    preflight: true,
    gate: { order: 6 },
    showOnSuccess: true,
  },
  {
    name: "file-growth",
    kind: "rule",
    command: "node",
    args: ["tooling/boundaries/file-size.mjs"],
    preflight: true,
    gate: { order: 4 },
    verdict: "warn-after-pr",
  },
  {
    name: "rule-rows",
    kind: "rule",
    command: "node",
    args: ["tooling/rules/rule-rows.mjs"],
    preflight: true,
    gate: { order: 10 },
  },
  {
    name: "cited-paths",
    kind: "rule",
    command: "node",
    args: ["tooling/boundaries/cited-paths.mjs"],
    preflight: true,
    gate: { order: 13 },
  },
  {
    name: "package-reads",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/package-reads.mjs"],
    preflight: true,
    gate: { order: 14 },
  },
  {
    name: "screen-pages",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/screen-pages.mjs"],
    preflight: true,
    gate: { order: 15 },
  },
  {
    name: "tsconfig-references",
    kind: "rule",
    command: "node",
    args: ["tooling/boundaries/reference-order.mjs"],
    preflight: true,
    gate: { order: 5 },
  },
  {
    name: "unused-exports",
    kind: "rule",
    command: "node",
    args: ["tooling/boundaries/interface-width.mjs"],
    preflight: true,
    gate: { order: 9 },
  },
  {
    name: "commit-authors",
    kind: "rule",
    command: "node",
    args: ["tooling/gate/commit-authors.mjs"],
    preflight: true,
    gate: { order: 7 },
    showOnSuccess: true,
  },
  {
    name: "timings",
    kind: "rule",
    command: "node",
    args: ["tooling/timings/timings.mjs", "--check"],
    preflight: true,
    gate: { order: 16 },
  },
  {
    name: "linear-branch",
    kind: "rule",
    command: "node",
    args: ["tooling/land-pull/linear-branch.mjs"],
    preflight: true,
    gate: { order: 11 },
    showOnSuccess: true,
  },
  {
    name: "spec-timeouts",
    kind: "rule",
    command: "node",
    args: ["tooling/specs/spec-timeouts.mjs"],
    preflight: true,
    gate: { order: 12 },
  },
  { name: "commit-titles", kind: "rule", command: "node", args: ["tooling/gate/commit-titles.mjs"], verdict: "warn" },
  { name: "broad-kill", kind: "rule", command: "node", args: ["tooling/worktrees/broad-kill.mjs"] },
  {
    name: "typed-values",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/typed-values.mjs"],
    gate: { order: 21 },
  },
  {
    name: "conflict-markers",
    kind: "rule",
    command: "node",
    args: ["tooling/land-pull/conflict-markers.mjs"],
    verdict: "warn",
  },
  {
    name: "migration-numbers",
    kind: "rule",
    command: "node",
    args: ["tooling/land-pull/migration-numbers.mjs"],
    verdict: "warn",
  },
  {
    name: "restored-files",
    kind: "rule",
    command: "node",
    args: ["tooling/land-pull/stale-tree.mjs"],
    verdict: "warn",
  },
  { name: "block-names-kept", kind: "rule", command: "node", args: ["tooling/source-checks/block-names-kept.mjs"] },
  {
    name: "banned-marks",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/banned-marks.mjs"],
    gate: { order: 22 },
  },
  { name: "changelog", kind: "rule", command: "node", args: ["tooling/release/changelog.mjs"], gate: { order: 23 } },
  {
    name: "firm-names",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/firm-names.mjs"],
    gate: { order: 24 },
  },
  {
    name: "licence",
    kind: "rule",
    command: "node",
    args: ["tooling/licence/licence.mjs"],
    gate: { order: 25 },
  },
  {
    name: "hosting-files",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/hosting-files.mjs"],
    gate: { order: 26 },
  },
  {
    name: "licence-answers",
    kind: "rule",
    command: "node",
    args: ["tooling/licence/licence.mjs", "--answers"],
    where: "ci",
  },
  { name: "deck-shapes-kept", kind: "rule", command: "node", args: ["tooling/source-checks/deck-shapes-kept.mjs"] },
  { name: "reload-stamp", kind: "rule", command: "node", args: ["tooling/source-checks/reload-stamp.mjs"] },
  { name: "storm-faults-kept", kind: "rule", command: "node", args: ["tooling/storm/storm-faults-kept.mjs"] },
  {
    name: "model-check",
    kind: "tests",
    command: "pnpm",
    args: ["check:specs"],
    env: { AIRDESIGN_SPEC_CACHE: specCache },
    narrow: changedSpecs,
    showOnSuccess: true,
  },
  {
    name: "spec-coverage",
    kind: "rule",
    command: "node",
    args: ["tooling/test-selection/spec-replays.mjs"],
    verdict: "warn",
  },
  { name: "spec-drift", kind: "rule", command: "node", args: ["tooling/specs/spec-sync.mjs"], verdict: "warn" },
  {
    name: "doom-never-knows",
    kind: "rule",
    command: "node",
    args: ["tooling/boundaries/doom-never-knows.mjs"],
    verdict: "block",
    showOnSuccess: true,
  },
  {
    name: "package-boundaries",
    kind: "rule",
    command: "pnpm",
    args: ["check:boundaries"],
    preflight: true,
    gate: { order: 8 },
  },
  { name: "typecheck", kind: "rule", command: "pnpm", args: ["typecheck"], lane: "outputs", gate: { order: 20 } },
  {
    name: "build",
    kind: "build",
    command: "pnpm",
    args: ["--filter", "!@airdesign/site", "-r", "--if-present", "run", "build"],
    lane: "outputs",
    gate: { order: 1, select: gateBuild },
  },
  {
    name: "site-build",
    kind: "build",
    command: "pnpm",
    args: ["--filter", "@airdesign/site...", "run", "build"],
    part: "scripts",
    lane: "outputs",
  },
  {
    name: "site-brackets",
    kind: "rule",
    command: "node",
    args: ["tooling/licence/site-brackets.mjs"],
    part: "scripts",
    lane: "outputs",
    needs: "site-build",
  },
  {
    name: "browser-build",
    kind: "build",
    command: "pnpm",
    args: ["build:browser"],
    part: ["design", "browser"],
    where: "ci",
    lane: "outputs",
  },
  {
    name: "browser-tests",
    kind: "tests",
    command: "pnpm",
    args: ["test:browser"],
    env: { AIRDESIGN_WEB_BUILT: "1" },
    part: ["design", "browser"],
    where: "ci",
    lane: "outputs",
    needs: "browser-build",
    ciLimit: 900,
    partArgs: browserArgs,
    partEnv: designShardEnv,
    judgedOnCi: true,
    stampOnFailure: true,
  },
  {
    name: "metrics",
    kind: "rule",
    command: "node",
    args: ["tooling/check/metrics.mjs"],
    partEnv: metricsShardEnv,
    sharded: true,
    after: "work",
    showOnSuccess: true,
  },
  {
    name: "design-findings",
    kind: "rule",
    command: "node",
    args: ["tooling/source-checks/design-findings.mjs"],
    after: "work",
    part: "findings",
    where: "ci",
    ciLimit: 480,
    verdict: "warn",
  },
]

const tuple = ({ name, command, args = [], env, partArgs, partEnv }, part, shard, changes = everyChange) => {
  const added = partEnv?.(part, shard)
  const stepEnv = env === undefined && added === undefined ? undefined : { ...env, ...added }
  return [
    name,
    command,
    [...args, ...(partArgs?.(part, shard, changes) ?? [])],
    ...(stepEnv === undefined ? [] : [stepEnv]),
  ]
}

const wrapStage = (steps) => (steps.length === 0 ? [] : [steps])

const stageFor = (rows, part, shard, changes) => {
  const lanes = new Map()
  const entries = []
  for (const row of rows) {
    const fullStep = tuple(row, part, shard, changes)
    const step = row.narrow === undefined ? fullStep : row.narrow(changes, fullStep, shard)
    if (step === undefined) continue
    if (row.lane === undefined) {
      entries.push(step)
    } else {
      if (!lanes.has(row.lane)) {
        const lane = []
        lanes.set(row.lane, lane)
        entries.push(lane)
      }
      lanes.get(row.lane).push(step)
    }
  }
  return entries
}

export const defineCheckSteps = (rows) => {
  const rerun = validate(rows)
  const byName = new Map(rows.map((row) => [row.name, row]))
  const parts = [...new Set(rows.flatMap(partsOf).filter((part) => part !== "all"))]
  const gate = rows.filter((row) => row.gate !== undefined).toSorted((a, b) => a.gate.order - b.gate.order)
  const runsOn = (name, ci) => ci || byName.get(name)?.where !== "ci"
  const outsideGate = rows.filter((row) => row.gate === undefined && row.where !== "ci" && row.kind === "rule")
  const namedBy = (changed = []) => outsideGate.filter((row) => (row.args ?? []).some((arg) => changed.includes(arg)))
  return {
    parts: () => [...parts],
    stagesFor: (part, ci = onCi(process.env), shard, changes = everyChange) => {
      const inPart = rows.filter(
        (row) => runsOn(row.name, ci) && (part === "all" || row.part === "all" || partsOf(row).includes(part)),
      )
      const splitsPart = shard !== undefined && inPart.some((row) => row.sharded)
      const chosen = splitsPart ? inPart.filter((row) => row.sharded) : inPart
      return [
        stageFor(
          chosen.filter((row) => row.after === undefined),
          part,
          shard,
          changes,
        ),
        stageFor(
          chosen.filter((row) => row.after === "work"),
          part,
          shard,
          changes,
        ),
      ].filter((stage) => stage.length > 0)
    },
    cheapGateStages: () => wrapStage(gate.filter((row) => row.gate.select === undefined).map((row) => tuple(row))),
    affectedGateStages: (selection) =>
      wrapStage([
        ...gate.map((row) => row.gate.select?.(selection, tuple(row))).filter((step) => step !== undefined),
        ...namedBy(selection.changed).map((row) => tuple(row)),
      ]),
    skippedByGate: (changed) => {
      const ran = new Set(namedBy(changed).map((row) => row.name))
      return outsideGate
        .filter((row) => !ran.has(row.name))
        .map((row) =>
          row.beforePush?.(changed)
            ? `${row.name} (pnpm land runs ${[row.command, ...row.args].join(" ")} before the push)`
            : row.name,
        )
    },
    beforePush: (changed) =>
      outsideGate
        .filter((row) => row.beforePush?.(changed) && !namedBy(changed).includes(row))
        .map((row) => tuple(row)),
    aloneCommand: (file) => rerun.gate.select({ tests: [file] }, tuple(rerun)).slice(1),
    rerunsAlone: (name) => name === rerun?.name,
    kindOf: (name) => byName.get(name)?.kind,
    isPreflight: (name) => byName.get(name)?.preflight === true,
    showsOutput: (name) => byName.get(name)?.showOnSuccess === true,
    failureHint: (name) => byName.get(name)?.failureHint,
    needs: (name) => byName.get(name)?.needs,
    stepLimit: (name, ci) => (ci ? (byName.get(name)?.ciLimit ?? 1200) : (byName.get(name)?.localLimit ?? 480)),
    mayPush: (failed, ran) => ran && failed.every((name) => byName.get(name)?.judgedOnCi === true),
    stampable: (failed, ran) => ran && failed.every((name) => byName.get(name)?.stampOnFailure === true),
    warns: (name, event) => {
      const verdict = byName.get(name)?.verdict
      return verdict === "warn" || (verdict === "warn-after-pr" && (event === "merge_group" || event === "push"))
    },
  }
}

export const checkSteps = defineCheckSteps(rows)

export const partOf = (argv) => {
  const given = argv.find((word) => word.startsWith("--part="))
  if (given === undefined) return "all"
  const part = given.slice("--part=".length)
  const parts = checkSteps.parts()
  if (!parts.includes(part)) throw new Error(`--part must be one of ${parts.join(", ")}, and it is ${part}.`)
  return part
}

export const shardOf = (argv) => {
  const given = argv.find((word) => word.startsWith("--shard="))
  if (given === undefined) return undefined
  const value = given.slice("--shard=".length)
  const [current, total] = /^[1-9]\d*\/[1-9]\d*$/.test(value) ? value.split("/").map(Number) : []
  if (current === undefined || current > total)
    throw new Error(`--shard must be a part of a whole, such as 1/3, and it is ${value}.`)
  return { current, total }
}

export const designShardOf = (env) => shardOf([`--shard=${env?.[designShardVariable] ?? "1/1"}`])
