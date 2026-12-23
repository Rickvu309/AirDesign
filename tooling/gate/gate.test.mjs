import { throws } from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fixtureGit } from "../shared/fixture-git.mjs"
import { once } from "node:events"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { spawnGroup, stepsOf } from "../check/check.mjs"
import { checkSteps } from "../check/check-steps.mjs"
import {
  ciAlsoRuns,
  estimatedSeconds,
  refuseUndefinedFolder,
  packagesFor,
  recordedSeconds,
  runGate,
  testsFor,
  unitSecondsBudget,
} from "./gate.mjs"
import { blockScopeFor, testsNamingBlocks } from "./gate-block-scope.mjs"
import { same } from "../shared/same.mjs"

const inventory = [
  ...Array.from({ length: 300 }, (_, at) => `packages/document/src/t${String(at).padStart(3, "0")}.test.ts`),
  "packages/oauth/src/grant.test.ts",
  "tests/edit-replay.test.ts",
]
const mapOf = (unitTests, parts = {}, readers = []) => ({
  everything: unitTests === "all",
  because: "pnpm-lock.yaml changes how every part runs",
  unitTests,
  readers,
  parts,
})
const document = inventory.slice(0, 300)
same(
  "an over-budget reader leaves room for the tests that fit, and untimed files weigh the median",
  testsFor({
    map: mapOf(["packages/document/"], {}, [document[0], document[1], document[2]]),
    related: [document[2], document[3], document[4]],
    inventory,
    changed: ["packages/document/src/x.ts"],
    seconds: { [document[0]]: 100, [document[2]]: 2, [document[3]]: 2 },
  }).files,
  [document[1], document[2], document[3], document[4]],
)
same(
  "the gate runs only unit test files in the folders the map reaches, the same folders ci runs",
  testsFor({
    map: mapOf(["packages/oauth/"]),
    related: [...document, "packages/oauth/src/grant.test.ts"],
    inventory,
    changed: [],
    seconds: { "packages/oauth/src/grant.test.ts": 2 },
  }),
  { files: ["packages/oauth/src/grant.test.ts"], reach: 1 },
)
same(
  "a change no unit test folder reaches runs no unit test",
  testsFor({ map: mapOf([]), related: [], inventory, changed: ["COMMANDS.md"] }),
  { files: [], reach: 0 },
)
const wide = testsFor({
  map: mapOf(["packages/document/", "tests/"]),
  related: document,
  inventory,
  changed: [],
  seconds: Object.fromEntries(document.map((file) => [file, 0])),
})
same(
  "a wide reach runs as many files as fit the seconds budget, each at 1 s plus half its recorded seconds, and leaves the rest to ci",
  [wide.files.length, wide.reach],
  [unitSecondsBudget, 301],
)
const timed = Object.fromEntries(document.map((file, at) => [file, at < 290 ? 2 : 0]))
same(
  "recorded seconds let the budget take the cheap files first",
  testsFor({ map: mapOf(["packages/document/"]), related: document, inventory, changed: [], seconds: timed }).files,
  [...document.slice(0, 2), ...document.slice(290)],
)
same(
  "tests in the pack a change sits in, then in packs that reach it, fill the budget before cheaper tests further away",
  testsFor({
    map: mapOf(["packages/document/"]),
    related: document,
    inventory,
    changed: [],
    seconds: timed,
    distance: (file) => (file.endsWith("t005.test.ts") || file.endsWith("t006.test.ts") ? 0 : 1),
  }).files,
  [...document.slice(5, 7), ...document.slice(290)],
)
same(
  "a changed test file in the reach always runs, even past the budget",
  testsFor({
    map: mapOf(["packages/document/"]),
    related: [],
    inventory,
    changed: ["packages/document/src/t299.test.ts", "packages/document/src/x.ts"],
    seconds: { "packages/document/src/t299.test.ts": 99 },
  }).files,
  ["packages/document/src/t299.test.ts"],
)
same(
  "a new test with an over-budget first timing stays in CI's reach and leaves room for a changed local test",
  testsFor({
    map: mapOf(["packages/document/"]),
    related: document.slice(0, 2),
    inventory,
    changed: document.slice(0, 2),
    firstTimings: { [document[0]]: 215.1 },
    seconds: { [document[0]]: 215.1, [document[1]]: 2 },
  }),
  { files: [document[1]], reach: 300 },
)
same(
  "a measured reader takes priority over optional related tests, even outside Vitest's import graph",
  testsFor({
    map: mapOf(["packages/document/", "tests/edit-replay.test.ts"], {}, ["tests/edit-replay.test.ts"]),
    related: document,
    inventory,
    changed: ["tests/journeys/new-journey.mjs"],
    seconds: { [document[0]]: 14, "tests/edit-replay.test.ts": 14 },
  }).files,
  ["tests/edit-replay.test.ts"],
)
same(
  "when the map runs everything, the gate considers readers within budget",
  testsFor({
    map: mapOf("all", {}, ["tests/edit-replay.test.ts"]),
    related: document,
    inventory,
    changed: ["tests/journeys/new-journey.mjs", ".github/workflows/ci.yml"],
    seconds: { "tests/edit-replay.test.ts": 2 },
  }).files,
  ["tests/edit-replay.test.ts"],
)
same(
  "when the map runs everything, the gate runs the changed test files and leaves the suite to ci",
  testsFor({
    map: mapOf("all"),
    related: document,
    inventory,
    changed: ["tests/edit-replay.test.ts", "pnpm-lock.yaml"],
  }),
  { files: ["tests/edit-replay.test.ts"], reach: 302 },
)
const root = fileURLToPath(new URL("../..", import.meta.url))
const taste = "packages/taste"
const radar = `${taste}/src/blocks/prove/radar/block.ts`
const agenda = `${taste}/src/blocks/plan/agenda/block.ts`
const prove = `${taste}/src/quality-cards/prove.test.ts`
const plan = `${taste}/src/quality-cards/plan.test.ts`
const qualityCards = [plan, prove]
const radarExample = `${taste}/src/flows-blocks.test.ts`
same(
  "a leaf edit relates explicit examples and leaves library-wide sweeps to CI",
  testsNamingBlocks(root, [radarExample, `${taste}/src/block-overflow.test.ts`], blockScopeFor(root, [radar])),
  [radarExample],
)
const cardTestsFor = (changed) =>
  testsFor({
    changed,
    map: mapOf([`${taste}/`], {}, qualityCards),
    related: qualityCards,
    inventory: qualityCards,
    blockScope: blockScopeFor(root, changed),
    seconds: { [plan]: 2, [prove]: 2 },
  })
same("a radar-only edit checks prove locally and leaves plan in CI's reach", cardTestsFor([radar]), {
  files: [prove],
  reach: 2,
})
same("edits to blocks in different needs check both needs", cardTestsFor([radar, agenda]).files, qualityCards)
same(
  "a changed verdict is mandatory for its own need",
  cardTestsFor([radar, `${taste}/files/verdicts/agenda/claude-sonnet-5-5.json`]).files,
  qualityCards,
)
for (const shared of [
  "packages/doom/src/layout/measure.ts",
  "apps/api/src/start.ts",
  `${taste}/files/cards/line.json`,
  `${taste}/src/parts/quote/part.ts`,
  `${taste}/src/catalog/by-need/prove.ts`,
  `${taste}/src/blocks/plan/phases/block.ts`,
  `${taste}/src/blocks/deleted-block.ts`,
]) {
  same(`${shared} can select quality cards for every need`, cardTestsFor([radar, shared]).files, qualityCards)
}
same(
  "the end names what only ci runs: the unit files left out and each part the map turned on",
  ciAlsoRuns(mapOf(["packages/document/"], { source: true, browser: true, journeys: true, scripts: false }), 75, 301),
  ["226 more unit test files the change reaches", "the browser tests (4 jobs)", "the journeys"],
)
same("a run of everything names why", ciAlsoRuns(mapOf("all", {}), 1, 302), [
  "every part, because pnpm-lock.yaml changes how every part runs",
  "301 more unit test files the change reaches",
])
same("a docs change leaves only the scripts part to ci", ciAlsoRuns(mapOf([], { source: true, scripts: true }), 0, 0), [
  "every script test and the site build",
])
same("no Vitest cache records nothing", recordedSeconds("/nowhere"), {})
const timingRoot = mkdtempSync(join(tmpdir(), "gate-seconds-"))
try {
  const cache = join(timingRoot, "node_modules/.vite/vitest/project")
  mkdirSync(cache, { recursive: true })
  mkdirSync(join(timingRoot, "tests"))
  writeFileSync(join(timingRoot, "tests/unit-seconds.json"), JSON.stringify({ cold: 32, warm: 12 }))
  writeFileSync(
    join(cache, "results.json"),
    JSON.stringify({ projects: { unit: { files: { warm: { duration: 4000 } } } } }),
  )
  same(
    "a fresh worktree uses the checked-in timings and local measurements take precedence",
    estimatedSeconds(timingRoot),
    {
      cold: 32,
      warm: 4,
    },
  )
} finally {
  rmSync(timingRoot, { recursive: true, force: true })
}

same(
  "each changed app or package folder is built, once, and a root file is not",
  packagesFor([
    "apps/web/src/editor/canvas.tsx",
    "apps/web/src/editor/toolbar.tsx",
    "packages/document/src/edit.ts",
    "pnpm-lock.yaml",
  ]),
  ["apps/web", "packages/document"],
)
same(
  "scripts, docs, specs and browser specs build nothing",
  packagesFor(["scripts/land.mjs", "AGENTS.md", "specs/undo/Undo.tla", "tests/browser/home.spec.ts"]),
  [],
)

const named = (chosen) => chosen.flatMap((stage) => stage.flatMap(stepsOf)).map(([name]) => name)
const cheap = checkSteps.cheapGateStages()
const preflight = [
  "test-imports",
  "format",
  "lint",
  "file-growth",
  "tsconfig-references",
  "lint-rules",
  "commit-authors",
  "package-boundaries",
  "unused-exports",
  "rule-rows",
  "linear-branch",
  "spec-timeouts",
  "cited-paths",
  "package-reads",
  "screen-pages",
  "timings",
]
const full = checkSteps.affectedGateStages({
  tests: ["a.test.ts"],
  tooling: ["scripts/land.test.mjs"],
  packages: ["apps/web", "packages/render"],
})

const shared = mkdtempSync(join(tmpdir(), "gate-shared-"))
try {
  const root = join(shared, "repo")
  const bin = join(shared, "bin")
  const trace = join(shared, "sweep-trace")
  mkdirSync(root)
  mkdirSync(bin)
  writeFileSync(trace, "")
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "pipe", env: fixtureGit() })
  git("init", "-qb", "main")
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.com",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "-qm",
    "Fixture",
  )
  git("update-ref", "refs/remotes/origin/main", "HEAD")
  for (let index = 0; index < 48; index += 1) {
    git("worktree", "add", "-q", "--no-checkout", "-b", `tree-${index}`, join(shared, `tree-${index}`))
    git("branch", `branch-${index}`)
  }
  cpSync(import.meta.dirname, join(root, "scripts"), { recursive: true })
  symlinkSync(join(import.meta.dirname, "..", ".agents"), join(root, ".agents"), "dir")
  writeFileSync(join(bin, "gh"), "#!/bin/sh\nexit 1\n", { mode: 0o755 })
  writeFileSync(
    join(bin, "git"),
    `#!/bin/sh
case "$1 $2" in
  "worktree list"|"for-each-ref --format=%(refname) %(objectname)")
    printf '%s\\n' "$*" >> "$GATE_SWEEP_TRACE"
    exec sleep 5
    ;;
esac
exec "$GATE_SWEEP_GIT" "$@"
`,
    { mode: 0o755 },
  )
  const budget = 3_000
  const env = {
    ...process.env,
    CI: "false",
    HOME: shared,
    PATH: `${bin}:${process.env.PATH}`,
    GATE_SWEEP_TRACE: trace,
    GATE_SWEEP_GIT: execFileSync("which", ["git"], { encoding: "utf8" }).trim(),
  }
  const started = performance.now()
  let stamped = false
  const result = await runGate({
    later: async () => [],
    run: async ([name, command, args]) => {
      if (checkSteps.kindOf(name) !== "report") return 0
      const child = spawnGroup(name, command, args, {
        cwd: root,
        env,
        stdio: "ignore",
        signal: AbortSignal.timeout(budget),
        killSignal: "SIGKILL",
      })
      return once(child, "close").then(
        ([status]) => status,
        () => 1,
      )
    },
    stamp: () => {
      stamped = true
    },
  })
  same("the gate leaves shared worktrees and branches alone", readFileSync(trace, "utf8"), "")
  same(
    "the gate stamps within three seconds in a repo with 48 other worktrees and 96 other branches",
    [stamped, result.failed, performance.now() - started < budget],
    [true, [], true],
  )
} finally {
  rmSync(shared, { recursive: true, force: true })
}

same("the cheap checks are the steps that wait for nothing and the fast repo rules", named(cheap), [
  ...preflight,
  "actionlint",
  "copy-in-tests",
  "typecheck",
  "typed-values",
  "banned-marks",
  "changelog",
  "firm-names",
  "licence",
  "hosting-files",
])
same("then the gate builds and tests what the diff reaches", named(full), [
  "build",
  "bundle-budgets",
  "unit-tests",
  "script-tests",
])
for (const name of [
  "browser-tests",
  "model-check",
  "spec-coverage",
  "bar",
  "metrics",
  "design-findings",
  "site-build",
]) {
  if ([...named(cheap), ...named(full)].includes(name)) throw new Error(`the gate runs ${name}, which ci runs`)
}
const ofName = (chosen, name) =>
  chosen
    .flat()
    .flatMap(stepsOf)
    .find(([each]) => each === name)
same(
  "the build covers each changed folder and what depends on it, one package at a time, since each tsc -b writes the dist it references",
  ofName(full, "build"),
  [
    "build",
    "pnpm",
    [
      "--workspace-concurrency=1",
      "--filter",
      "...{./apps/web}",
      "--filter",
      "...{./packages/render}",
      "--filter",
      "!@airdesign/site",
      "-r",
      "--if-present",
      "run",
      "build",
    ],
  ],
)
const builtBy = (args) =>
  execFileSync(
    "pnpm",
    [
      ...args.slice(0, args.indexOf("--if-present")),
      "exec",
      "node",
      "-e",
      "console.log(process.env.PNPM_PACKAGE_NAME)",
    ],
    { cwd: fileURLToPath(new URL("../..", import.meta.url)), encoding: "utf8" },
  )
    .split("\n")
    .filter(Boolean)
    .sort()
const doomBuild = builtBy(ofName(checkSteps.affectedGateStages({ packages: ["packages/doom"] }), "build")[2])
same(
  "a Doom change builds Doom and what depends on it but not the site, as ci's build step leaves the site to the scripts part",
  [doomBuild.includes("@airdesign/doom"), doomBuild.includes("web"), doomBuild.includes("@airdesign/site")],
  [true, true, false],
)
const testStep = ofName(checkSteps.stagesFor("all", false), "unit-tests")
same(
  "the unit-tests step runs only the chosen files, niced on two workers, with the unit-tests step's settings",
  ofName(full, "unit-tests"),
  [
    "unit-tests",
    "nice",
    ["-n", "10", testStep[1], "tooling/test-selection/selected-unit-tests.mjs", "2", "a.test.ts"],
    testStep[3],
  ],
)
same("the script-tests step runs only the chosen files", ofName(full, "script-tests"), [
  "script-tests",
  "node",
  ["tooling/vitest/tooling-tests.mjs", "scripts/land.test.mjs"],
])
same(
  "a taste or Doom change checks the drawings it reaches if few, an editor change none, and ci every drawing",
  [
    ofName(checkSteps.affectedGateStages({ packages: ["packages/taste"] }), "same-drawings"),
    ofName(checkSteps.affectedGateStages({ packages: ["packages/doom"] }), "same-drawings")?.[2],
    ofName(full, "same-drawings"),
    ofName(checkSteps.stagesFor("source", true), "same-drawings"),
  ],
  [
    ["same-drawings", "node", ["tooling/skiair/gate.mjs"]],
    ["tooling/skiair/gate.mjs"],
    undefined,
    ["same-drawings", "pnpm", ["skiair:all"]],
  ],
)
same(
  "a docs change runs the cheap checks alone",
  checkSteps.affectedGateStages({ tests: [], tooling: [], packages: [] }),
  [],
)
const gateOf = async (failing, all = false) => {
  const events = []
  let stamped = 0
  const result = await runGate({
    later: async () => {
      events.push("choose")
      return checkSteps.affectedGateStages({ tests: ["a.test.ts"], tooling: [], packages: ["apps/web"] })
    },
    all,
    run: async ([name]) => {
      events.push(name)
      return failing.includes(name) ? 1 : 0
    },
    stamp: () => {
      stamped += 1
    },
  })
  return { events, stamped, failed: result.failed }
}
const passed = await gateOf([])
same("a passing gate stamps the commit once", passed.stamped, 1)
same("the gate starts choosing its tests before the cheap checks run, so the two overlap", passed.events[0], "choose")
same(
  "the gate starts the preflight checks in table order before the other cheap checks",
  passed.events.slice(1, preflight.length + 1).sort(),
  [...preflight].sort(),
)
const running = []
const lintRelease = Promise.withResolvers()
const typecheckRelease = Promise.withResolvers()
const overlap = runGate({
  later: async () => full,
  run: async ([name]) => {
    running.push(name)
    if (name === "lint") await lintRelease.promise
    if (name === "typecheck") await typecheckRelease.promise
    return 0
  },
  stamp: () => {},
})
await new Promise(setImmediate)
const beforeLintFinishes = [...running]
lintRelease.resolve()
await new Promise(setImmediate)
const beforeTypecheckFinishes = [...running]
typecheckRelease.resolve()
await overlap
same("typecheck starts while the independent lint check runs", beforeLintFinishes.includes("typecheck"), true)
same("the build waits for typecheck to finish writing its outputs", beforeTypecheckFinishes.includes("build"), false)
same("the build starts after typecheck finishes", running.includes("build"), true)

for (const failing of ["format", "lint", "file-growth", "package-boundaries", "typecheck", "typed-values"]) {
  const early = await gateOf([failing])
  same(`a ${failing} failure stamps nothing`, early.stamped, 0)
  same(
    `and runs no affected steps after ${failing}`,
    early.events.filter((name) => name !== "choose").sort(),
    named(cheap).sort(),
  )
}
for (const failing of ["build", "unit-tests", "actionlint", "copy-in-tests"]) {
  const late = await gateOf([failing])
  same(`a ${failing} failure stamps nothing`, [late.stamped, late.failed], [0, [failing]])
}
const stalled = Promise.withResolvers()
const started = []
let failure
const failingGate = runGate({
  later: async () => full,
  run: async ([name]) => {
    started.push(name)
    if (name === "typecheck") await stalled.promise
    return name === "lint" ? 1 : 0
  },
  stamp: () => {
    throw new Error("a failed gate stamped")
  },
}).then((result) => {
  failure = result.failed
})
await new Promise(setImmediate)
stalled.resolve()
same("lint fails the gate while typecheck is still running", failure, ["lint"])
await failingGate
same("the stalled typecheck started", started.includes("typecheck"), true)

same(
  "--all reaches the affected steps and reports every failure without stamping",
  await gateOf(["lint", "copy-in-tests", "unit-tests"], true).then(({ events, failed, stamped }) => [
    events.includes("build"),
    failed,
    stamped,
  ]),
  [true, ["lint", "copy-in-tests", "unit-tests"], 0],
)

let unchosen = ""
try {
  await runGate({
    later: async () => {
      throw new Error("prove --plan crashed")
    },
    run: async () => 0,
    stamp: () => {
      throw new Error("a gate that chose nothing stamped")
    },
  })
} catch (error) {
  unchosen = error.message
}
same("a gate that cannot choose its tests fails and stamps nothing", unchosen, "prove --plan crashed")

console.log("gate tests passed")

if (!named(cheap).includes("unused-exports")) throw new Error("unused package exports must stop the gate")

const reported = []
let reportStamp = 0
await runGate({
  later: async () => full,
  run: async (step) => {
    reported.push(step)
    return 0
  },
  stamp: () => {
    reportStamp += 1
  },
  report: async () => {
    throw new Error("deliberate report failure")
  },
})
const unreported = []
await runGate({
  later: async () => full,
  run: async (step) => {
    unreported.push(step)
    return 0
  },
  stamp: () => {},
})
same("even a crashed report changes no chosen step", reported, unreported)
same("a crashed report cannot change push eligibility", reportStamp, 1)

const worktree = mkdtempSync(join(tmpdir(), "gate-root-"))
try {
  const stray = join(worktree, "undefined")
  refuseUndefinedFolder(worktree)
  writeFileSync(stray, "")
  refuseUndefinedFolder(worktree)
  rmSync(stray)
  mkdirSync(stray)
  throws(() => refuseUndefinedFolder(worktree), /Remove the top-level undefined\/ folder/)
} finally {
  rmSync(worktree, { recursive: true, force: true })
}
