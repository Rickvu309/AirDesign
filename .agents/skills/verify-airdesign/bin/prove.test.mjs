import { execFileSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { testsFor, unitSecondsBudget } from "../../../../tooling/gate/gate.mjs"
import { unrecordedSeconds } from "../../../../tooling/timings/spec-seconds.mjs"
import { journeysRerun } from "./prove-drives.mjs"
import { proofPlan } from "./prove-plan.mjs"
import { budgetedUnitStep, lookResult, playwrightResult, readFacts } from "./prove.mjs"
import { fixtureGit } from "../../../../tooling/shared/fixture-git.mjs"

const rules = [
  { name: "check", script: ["check"], paths: [""] },
  { name: "browser-tests", script: ["test:browser"], paths: ["apps/web/", "tests/browser/"] },
]

const facts = {
  base: "2c036f24",
  head: "1a2b3c4d",
  rules,
  moved: [],
  screens: {
    "/screens/s41-01-editor-grid-default": "editor",
    "/screens/s42-02-editor-agent-run-complete": "editor",
    "/screens/s31-04-decks-browse-all-decks-grid": "decks",
  },
  states: [
    { name: "agent-empty", design: "/screens/s42-02-editor-agent-run-complete" },
    { name: "agent-done", design: "/screens/s42-02-editor-agent-run-complete" },
    { name: "decks-all", design: "/screens/s31-04-decks-browse-all-decks-grid" },
    { name: "grid-add-added", design: "/screens/s41-01-editor-grid-default" },
    { name: "deck-gone", design: null },
  ],
  replays: [
    { name: "person-undo", by: ["tests/spec-replay.test.ts"] },
    { name: "usage", by: ["packages/usage/src/ledger.test.ts"] },
  ],
  scripts: {
    "scripts/metrics.mjs": [],
    "scripts/metrics.test.mjs": ["scripts/metrics.mjs"],
    "scripts/check.mjs": ["scripts/metrics.mjs"],
    "scripts/check.test.mjs": ["scripts/check.mjs"],
    "scripts/land.test.mjs": [],
  },
  reads: {
    "scripts/rule-table.test.mjs": ["AGENTS.md", "COMMANDS.md"],
    "scripts/ci-parts.test.mjs": [".github/workflows/ci.yml"],
    "scripts/ci-queued.test.mjs": [".github/workflows/ci.yml", ".github/actions/queued/action.yml"],
    "scripts/check-specs.test.mjs": ["specs/edit/"],
    ".agents/skills/verify-airdesign/features/features.test.mjs": [".agents/skills/verify-airdesign/journeys/"],
  },
  copy: {
    "apps/web/src/copy/aira-copy.ts": ["apps/web/src/aira/aira-panel.tsx", "apps/web/src/editor/aira-target.ts"],
    "apps/web/src/copy/deck-time-copy.ts": ["apps/web/src/components/ui/deck-card.tsx"],
    "apps/web/src/copy/text-copy.ts": ["apps/web/src/copy/aira-copy.ts", "apps/web/src/copy/loop-copy.ts"],
    "apps/web/src/copy/loop-copy.ts": ["apps/web/src/copy/text-copy.ts"],
  },
  browser: {
    "tests/browser/design-panel.ts": [],
    "tests/browser/person-undo.spec.ts": [],
    "tests/browser/color.spec.ts": ["tests/browser/design-panel.ts"],
    "tests/browser/home.spec.ts": [],
  },
}

const plan = (changed, more = {}) => proofPlan({ ...facts, changed, ...more })
const step = (changed, kind, more) => plan(changed, more).steps.find((each) => each.kind === kind)

describe("proofPlan", () => {
  it("a changed browser spec is planned five times on one worker under a CPU limit", () => {
    expect(step(["tests/browser/person-undo.spec.ts"], "browser-tests")).toMatchObject({
      specs: ["tests/browser/person-undo.spec.ts"],
      repeat: 5,
      workers: 1,
      cpu: "200%",
    })
    expect(step(["tests/browser/design-panel.ts"], "browser-tests").specs).toEqual(["tests/browser/color.spec.ts"])
  })

  it("many reached specs run once on every worker the machine allows, and a few repeat on one", () => {
    const names = Array.from({ length: 7 }, (_, at) => `tests/browser/spec-${String(at)}.spec.ts`)
    const more = { browser: Object.fromEntries(names.map((name) => [name, []])), browserWorkers: 3 }
    expect(step(names, "browser-tests", more)).toMatchObject({ repeat: 1, workers: 3, cpu: "600%" })
    expect(step(names.slice(1), "browser-tests", more)).toMatchObject({ repeat: 5, workers: 1, cpu: "200%" })
  })

  it("a change to undo selects its unit test and its model when covered", () => {
    expect(step(["packages/doom/src/undo.ts"], "unit-tests")).toMatchObject({
      tests: "related",
      files: ["packages/doom/src/undo.ts"],
    })
  })

  it("a moved covered name plans that spec's TLC and its replay file", () => {
    expect(step(["packages/doom/src/undo.ts"], "model-check", { moved: ["person-undo"] })).toMatchObject({
      topics: ["person-undo"],
      replays: ["tests/spec-replay.test.ts"],
    })
    expect(step(["specs/usage/Usage.tla"], "model-check").replays).toEqual(["packages/usage/src/ledger.test.ts"])
    expect(step(["packages/doom/src/undo.ts"], "model-check")).toBeUndefined()
  })

  it("app code with no changed spec plans a note asking for the failing spec", () => {
    expect(step(["apps/web/src/decks/home.tsx"], "note").text).toContain("Write the failing spec first")
    expect(step(["apps/web/src/decks/home.tsx", "tests/browser/home.spec.ts"], "note")).toBeUndefined()
    expect(step(["apps/web/src/decks/home.test.tsx"], "note")).toBeUndefined()
  })

  it("plans the sibling test and every test that imports a changed script", () => {
    expect(step(["scripts/metrics.mjs"], "script-tests").files).toEqual([
      "scripts/check.test.mjs",
      "scripts/metrics.test.mjs",
    ])
    expect(step(["scripts/land.test.mjs"], "script-tests").files).toEqual(["scripts/land.test.mjs"])
  })

  it("plans each script test that reads a changed file, though no script changed", () => {
    expect(step(["AGENTS.md"], "script-tests").files).toEqual(["scripts/rule-table.test.mjs"])
    expect(step([".github/workflows/ci.yml"], "script-tests").files).toEqual([
      "scripts/ci-parts.test.mjs",
      "scripts/ci-queued.test.mjs",
    ])
    expect(step(["specs/edit/Edit.tla"], "script-tests").files).toEqual(["scripts/check-specs.test.mjs"])
    expect(step(["specs/run/Run.tla"], "script-tests")).toBeUndefined()
    expect(step(["README.md"], "script-tests")).toBeUndefined()
  })

  it("leaves a unit test that reads a changed file to the unit tests", () => {
    expect(step([".agents/skills/verify-airdesign/journeys/theme.mjs"], "script-tests")).toBeUndefined()
  })

  it("joins the tests that import a changed script with the tests that read a changed file", () => {
    expect(step(["scripts/metrics.mjs", "AGENTS.md"], "script-tests").files).toEqual([
      "scripts/check.test.mjs",
      "scripts/metrics.test.mjs",
      "scripts/rule-table.test.mjs",
    ])
  })

  it("looks at the states whose design screen sits in a touched area", () => {
    expect(step(["apps/web/src/decks/home.tsx"], "look").states).toEqual(["decks-all"])
    expect(step(["packages/render/src/slide-canvas.tsx"], "look").states).toEqual([
      "agent-done",
      "agent-empty",
      "grid-add-added",
    ])
    expect(step([".agents/skills/verify-airdesign/look/states/deck-gone.mjs"], "look").states).toEqual(["deck-gone"])
    expect(step(["apps/web/src/decks/home.test.tsx"], "look")).toBeUndefined()
  })

  it("keeps every editor state for a Grid change, since the editor page imports Grid and shows it only at runtime", () => {
    expect(step(["apps/web/src/editor/editor-grid.tsx"], "look").states).toEqual([
      "agent-done",
      "agent-empty",
      "grid-add-added",
    ])
  })

  it("looks at every state for a theme token change, since imports cannot see CSS", () => {
    expect(step(["packages/theme/src/tokens.css"], "look")?.states).toEqual([
      "agent-done",
      "agent-empty",
      "deck-gone",
      "decks-all",
      "grid-add-added",
    ])
  })

  it("looks at the deck list too for a shared components/ui change", () => {
    expect(step(["apps/web/src/components/ui/button.tsx"], "look")?.states).toContain("decks-all")
  })

  it("looks at the states that show a changed copy file's words", () => {
    expect(step(["apps/web/src/copy/aira-copy.ts"], "look")?.states).toContain("agent-done")
  })

  it("follows a copy file through the copy files that read it, and stops at a loop", () => {
    expect(step(["apps/web/src/copy/text-copy.ts"], "look")?.states).toEqual([
      "agent-done",
      "agent-empty",
      "grid-add-added",
    ])
  })

  it("looks at every state for a copy file that only a shared component shows", () => {
    expect(step(["apps/web/src/copy/deck-time-copy.ts"], "look")?.states).toHaveLength(facts.states.length)
  })

  it("suggests the speed bench when the editor or the painter changes", () => {
    expect(step(["packages/render/src/slide-canvas.tsx"], "bench").because).toBe(
      "packages/render/src/slide-canvas.tsx changed",
    )
    expect(step(["apps/web/src/editor/editor-grid.tsx"], "bench")).toBeDefined()
    expect(step(["apps/web/src/editor/editor-grid.test.tsx"], "bench")).toBeUndefined()
    expect(step(["apps/web/src/decks/home.tsx"], "bench")).toBeUndefined()
  })

  it("names the suites ci also runs and runs nothing for a change outside code", () => {
    const words = plan(["GLOSSARY.md"])
    expect(words.steps).toEqual([])
    expect(words.ciAlso).toEqual(["check"])
    expect(plan(["tests/browser/home.spec.ts"]).ciAlso).toEqual(["check", "browser-tests"])
  })
})

describe("readFacts", () => {
  it("graphs the script imports of tracked and unignored files", async ({ onTestFinished }) => {
    const repo = mkdtempSync(path.join(tmpdir(), "proof-facts-"))
    onTestFinished(() => rmSync(repo, { recursive: true, force: true }))
    for (const dir of ["apps/web/src", "apps/api", "scripts", "specs"])
      mkdirSync(path.join(repo, dir), { recursive: true })
    const testFixtures = path.join(repo, "tests")
    mkdirSync(path.join(testFixtures, "browser"), { recursive: true })
    for (const app of ["web", "api"]) writeFileSync(path.join(repo, "apps", app, "package.json"), "{}")
    for (const file of ["tooling/shared/git-files.mjs", "tooling/test-selection/spec-replays.mjs"]) {
      mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
      copyFileSync(new URL(`../../../../${file}`, import.meta.url), path.join(repo, file))
    }
    writeFileSync(path.join(repo, ".gitignore"), "/scripts/generated.test.mjs\n")
    writeFileSync(path.join(repo, "scripts/generated.test.mjs"), 'import { changed } from "./changed.mjs"')
    writeFileSync(path.join(repo, "scripts/source.test.mjs"), 'import { changed } from "./changed.mjs"')
    mkdirSync(path.join(repo, "tooling/gate"), { recursive: true })
    writeFileSync(path.join(repo, "tooling/gate/test-reads.mjs"), "export const testReads = () => ({})")
    const git = (...args) => execFileSync("git", args, { cwd: repo, stdio: "pipe", env: fixtureGit() })
    git("init", "-q")
    git("-c", "user.name=proof", "-c", "user.email=proof@example.com", "commit", "-qm", "base", "--allow-empty")
    const facts = await readFacts(repo, "HEAD")
    expect(facts.scripts).toHaveProperty(["scripts/source.test.mjs"], ["scripts/changed.mjs"])
    expect(facts.scripts).not.toHaveProperty(["scripts/generated.test.mjs"])
    git("add", "-f", "scripts/generated.test.mjs")
    expect((await readFacts(repo, "HEAD")).scripts).toHaveProperty(
      ["scripts/generated.test.mjs"],
      ["scripts/changed.mjs"],
    )
  })

  it("names the app files that read each copy file, leaving out tests", async ({ onTestFinished }) => {
    const repo = mkdtempSync(path.join(tmpdir(), "proof-copy-"))
    onTestFinished(() => rmSync(repo, { recursive: true, force: true }))
    for (const dir of ["apps/web/src/copy", "apps/web/src/aira", "apps/web/src/editor", "apps/api", "scripts", "specs"])
      mkdirSync(path.join(repo, dir), { recursive: true })
    const testFixtures = path.join(repo, "tests")
    mkdirSync(path.join(testFixtures, "browser"), { recursive: true })
    for (const app of ["web", "api"]) writeFileSync(path.join(repo, "apps", app, "package.json"), "{}")
    for (const file of ["tooling/shared/git-files.mjs", "tooling/test-selection/spec-replays.mjs"]) {
      mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
      copyFileSync(new URL(`../../../../${file}`, import.meta.url), path.join(repo, file))
    }
    mkdirSync(path.join(repo, "tooling/gate"), { recursive: true })
    writeFileSync(path.join(repo, "tooling/gate/test-reads.mjs"), "export const testReads = () => ({})")
    const write = (file, text) => writeFileSync(path.join(repo, "apps/web/src", file), text)
    write("copy/aira-copy.ts", "export const airaCopy = {}")
    write("aira/panel.tsx", 'import { airaCopy } from "@/copy/aira-copy"')
    write("aira/panel.test.tsx", 'import { airaCopy } from "@/copy/aira-copy"')
    write("editor/target.ts", 'import { airaCopy } from "../copy/aira-copy"')
    write("copy/text-copy.ts", "export const textCopy = {}")
    write("copy/label-copy.ts", 'import { textCopy } from "./text-copy"')
    execFileSync("git", ["init", "-q"], { cwd: repo, env: fixtureGit() })
    execFileSync(
      "git",
      ["-c", "user.name=p", "-c", "user.email=p@example.com", "commit", "-qm", "b", "--allow-empty"],
      {
        cwd: repo,
        env: fixtureGit(),
      },
    )
    expect((await readFacts(repo, "HEAD")).copy).toEqual({
      "apps/web/src/copy/aira-copy.ts": ["apps/web/src/aira/panel.tsx", "apps/web/src/editor/target.ts"],
      "apps/web/src/copy/text-copy.ts": ["apps/web/src/copy/label-copy.ts"],
    })
  })
})

describe("playwrightResult", () => {
  const rerun = (failed) => journeysRerun(failed)
  const report = (names) => ({
    stats: { expected: 2, unexpected: names.length },
    suites: [{ specs: names.map((title) => ({ ok: false, file: "journeys.spec.ts", line: 96, title })) }],
  })

  it("counts passed of total and names the command that reruns only the failed journeys", () => {
    expect(playwrightResult({ status: 1 }, report(["deck-view", "path-paint"]), "/run/journeys.log", rerun)).toEqual({
      passed: false,
      result: "FAILED 2/4",
      rerun: `JOURNEYS_CHANGED='["deck-view","path-paint"]' pnpm test:journeys`,
    })
    expect(playwrightResult({ status: 0 }, report([]), "/run/journeys.log", rerun)).toEqual({
      passed: true,
      result: "PASSED 2/2",
      rerun: undefined,
    })
  })

  it("says FAILED when the build stops before any test", () => {
    expect(playwrightResult({ status: 1 }, undefined, "/run/journeys.log", rerun)).toEqual({
      passed: false,
      result: "FAILED before any test ran: /run/journeys.log",
      rerun: undefined,
    })
  })
})

describe("lookResult", () => {
  it("says FAILED when the sheet stops before it is written", () => {
    const stopped = { status: 1, output: "verify-airdesign sheet: ENOSPC: no space left on device\n" }
    expect(lookResult(stopped, "/run/sheet", "/run/look.log.sheet")).toEqual({
      passed: false,
      result: "FAILED before the sheet was written, see /run/look.log.sheet",
    })
  })

  it("names the states that failed and the findings of a written sheet", () => {
    const answer = (failed) => ({
      status: 0,
      output: `${JSON.stringify({ count: 12, states: 180, failed, unreached: ["deck-gone", "decks-all"].slice(0, failed), summary: "/run/sheet/sheet-00.png" })}\n`,
    })
    expect(lookResult(answer(2), "/run/sheet", "/run/look.log.sheet")).toEqual({
      passed: false,
      result: "FAILED 2 of 180 states (deck-gone, decks-all), findings 12, sheet /run/sheet/sheet-00.png",
    })
    expect(lookResult(answer(0), "/run/sheet", "/run/look.log.sheet")).toEqual({
      passed: true,
      result: "PASSED 180 states, findings 12, sheet /run/sheet/sheet-00.png",
    })
  })
})

describe("budgetedUnitStep", () => {
  it("keeps full-reach changes (package.json or json edits) in the small lane and runs only budgeted files", async () => {
    const ran = []
    const step = budgetedUnitStep({
      picked: { files: ["packages/doom/src/media-bytes.test.ts"], reach: 359 },
      budgetSeconds: 15,
      json: "/tmp/unit.json",
      runSelected: async (files, json) => {
        ran.push({ files, json })
        return { passed: true, result: "PASSED 12 tests" }
      },
    })
    expect(step.lane).toBe("small")
    expect(step.what).toContain("1 of 359")
    expect(step.what).toContain("358 deferred to ci")
    expect(await step.go()).toEqual({ passed: true, result: "PASSED 12 tests" })
    expect(ran).toEqual([{ files: ["packages/doom/src/media-bytes.test.ts"], json: "/tmp/unit.json" }])
  })

  it("defers every unit file to ci in the small lane when none fit the local budget", async () => {
    const ran = []
    const step = budgetedUnitStep({
      picked: { files: [], reach: 359 },
      budgetSeconds: 15,
      json: "/tmp/unit.json",
      runSelected: async (files) => {
        ran.push(files)
        return { passed: true, result: "should not run" }
      },
    })
    expect(step.lane).toBe("small")
    expect(await step.go()).toEqual({
      passed: true,
      result: "PASSED 0 local tests; ci runs all 359 reached unit files",
    })
    expect(ran).toEqual([])
  })
})

it("runs only the unit files the local gate budget picks, whatever the change reaches", async () => {
  const inventory = Array.from({ length: 12 }, (_, at) => `packages/p${String(at % 3)}/src/t${String(at)}.test.ts`)
  const sources = Array.from({ length: 6 }, (_, at) => `packages/p${String(at % 3)}/src/t${String(at)}.ts`)
  await fc.assert(
    fc.asyncProperty(
      fc.dictionary(fc.constantFrom(...inventory), fc.integer({ min: 0, max: 40 })),
      fc.subarray(sources, { minLength: 1 }),
      fc.subarray(inventory),
      fc.constantFrom("all", "folders"),
      async (seconds, changed, related, reach) => {
        const map = {
          unitTests: reach === "all" ? "all" : [...new Set(changed.map((file) => file.split("/src/")[0] + "/"))],
          readers: [],
        }
        const picked = testsFor({ map, related, inventory, changed, seconds })
        const ran = []
        const step = budgetedUnitStep({
          picked: { ...picked, related },
          budgetSeconds: unitSecondsBudget,
          json: "/tmp/unit.json",
          runSelected: async (files) => {
            ran.push(...files)
            return { passed: true, result: "" }
          },
        })
        await step.go()
        const estimate = unrecordedSeconds(seconds)
        const cost = (file) => 1 + estimate(file) / 2
        const own = new Set(changed.map((file) => file.replace(/\.ts$/, ".test.ts")))
        const spent = ran.filter((file) => !own.has(file)).reduce((sum, file) => sum + cost(file), 0)
        expect(ran.every((file) => picked.files.includes(file))).toBe(true)
        expect(spent).toBeLessThanOrEqual(unitSecondsBudget)
      },
    ),
    { numRuns: 200 },
  )
})
