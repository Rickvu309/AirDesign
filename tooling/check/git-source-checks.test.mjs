import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { loadWorkspace } from "ts-packwerk"
import { topics } from "../specs/check-specs.mjs"
import { replays } from "../test-selection/spec-replays.mjs"
import { coveredSpecs } from "../specs/spec-sync.mjs"
import { readChangeGraph } from "../test-selection/change-map.mjs"
import { doomOffences } from "../boundaries/doom-never-knows.mjs"
import { hookHeavyFaults } from "../boundaries/hook-heavy-import.mjs"
import { browserFaults } from "./metrics.mjs"
import { specFiles } from "../timings/spec-seconds.mjs"
import { ruleGaps } from "../rules/bug-rule.mjs"
import { blockScopeFor } from "../gate/gate-block-scope.mjs"
import { unbuiltDependencies } from "../boundaries/reference-order.mjs"
import { specTimeoutFaults } from "../specs/spec-timeouts.mjs"
import { todoCount } from "../boundaries/todo-ceiling.mjs"
import { toolingTests } from "../vitest/tooling-tests.mjs"
import { typecheckProjects } from "../boundaries/typecheck.mjs"
import { typedValues } from "../source-checks/typed-values.mjs"
import { unitTestFiles } from "../test-selection/unit-test-files.mjs"

const repo = async (run) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "git-source-checks-"))
  const git = (...args) => execFileSync("git", args, { cwd: root })
  const put = (file, content) => {
    const full = path.join(root, file)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content)
  }
  try {
    git("init", "-q")
    await run({ root, git, put })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

const detected = (name, file, content, inspect) =>
  test(name, () =>
    repo(({ root, git, put }) => {
      put(".gitignore", `/${file}\n`)
      put(file, content)
      assert.equal(inspect(root), false, `ignored ${file}`)
      git("add", "-f", "--", file)
      assert.equal(inspect(root), true, `force-staged ${file}`)
    }),
  )

const plugin = "tooling/oxlint-plugin-airdesign"
test("lint rule registration ignores generated rule files", () =>
  repo(({ root, git, put }) => {
    const generated = `${plugin}/rules/generated.js`
    put(".gitignore", `/${generated}\n`)
    put(`${plugin}/index.js`, "export default {}")
    put(`${plugin}/oxlintrc.json`, "{}")
    put(generated, "export default {}")
    assert.deepEqual(ruleGaps(root), [])
    git("add", "-f", "--", generated)
    assert.ok(ruleGaps(root).includes("generated has no test"))
  }))

detected(
  "spec timeouts ignore generated tests",
  "apps/site/.astro/replay.test.ts",
  'import { dumpSpec } from "../../../scripts/check-specs.mjs"\nit("runs the model", () => dumpSpec())\n',
  (root) => specTimeoutFaults(root).length > 0,
)
detected(
  "typed design values ignore generated guides",
  "packages/taste/files/generated/SKILL.md",
  "Set the gap to 25 px.\n",
  (root) => typedValues(root).length > 0,
)
detected(
  "the pack todo ceiling ignores generated baselines",
  "apps/site/.astro/pack_todo.yml",
  "pack:\n  target:\n    violations: [privacy]\n    files: [feature.ts]\n",
  (root) => todoCount(root) > 0,
)
detected("the tooling runner ignores generated tests", "scripts/generated.test.mjs", "", (root) =>
  toolingTests(root).includes("scripts/generated.test.mjs"),
)
detected("the gate test inventory ignores generated tests", "apps/site/generated/generated.test.ts", "", (root) =>
  unitTestFiles(root).includes("apps/site/generated/generated.test.ts"),
)
detected("project discovery ignores generated tsconfigs", "apps/generated/tsconfig.json", "{}", (root) =>
  typecheckProjects(root).includes("./apps/generated"),
)
test("reference order ignores generated projects and configs", () =>
  repo(({ root, git, put }) => {
    const project = "apps/generated"
    const manifest = `${project}/package.json`
    const config = `${project}/tsconfig.generated.json`
    put(".gitignore", `/${manifest}\n/${config}\n`)
    put("packages/core/tsconfig.json", '{"compilerOptions":{"composite":true}}')
    put(manifest, '{"scripts":{"build":"tsc -b"},"dependencies":{"@airdesign/core":"workspace:*"}}')
    put(config, '{"references":[{"path":"../../packages/core"}]}')
    assert.deepEqual(unbuiltDependencies(root), [])
    git("add", "-f", "--", manifest)
    assert.equal(unbuiltDependencies(root).length, 1)
    git("add", "-f", "--", config)
    assert.deepEqual(unbuiltDependencies(root), [])
  }))
test("block scoping ignores generated references", () =>
  repo(({ root, git, put }) => {
    const block = "packages/taste/src/blocks/state/example/block.ts"
    const generated = "packages/taste/src/generated.ts"
    put(".gitignore", `/${generated}\n`)
    put(block, "")
    put("packages/taste/src/catalog/by-need/state.ts", 'import "../../blocks/state/example/block.js"')
    put(generated, 'import "./blocks/state/example/block.js"')
    assert.deepEqual(blockScopeFor(root, [block])?.needs, new Set(["state"]))
    git("add", "-f", "--", generated)
    assert.equal(blockScopeFor(root, [block]), undefined)
  }))

detected(
  "browser skip metrics ignore generated specs",
  "tests/browser/generated.skip.spec.ts",
  'test.skip("a generated test", () => {})',
  (root) => browserFaults(root) > 0,
)
detected("browser shards ignore generated specs", "tests/browser/generated.spec.ts", "", (root) =>
  specFiles(root).includes("generated.spec.ts"),
)
detected(
  "the core lint ignores generated files",
  "packages/doom/src/generated.json",
  "{}",
  (root) => doomOffences(root).length > 0,
)
detected(
  "hook lint ignores generated tests",
  "apps/site/.astro/setup.test.ts",
  'beforeEach(() => import("@airdesign/catalog"))',
  (root) => hookHeavyFaults(root).length > 0,
)
test("the gate dependency graph ignores generated manifests", () =>
  repo(({ root, git, put }) => {
    const generated = "apps/generated/package.json"
    put(".gitignore", `/${generated}\n`)
    put("pnpm-workspace.yaml", "packages:\n  - apps/*\n")
    put("tests/browser/spec-seconds.json", '{"seconds":{}}')
    put(generated, '{"name":"generated"}')
    const packages = () => readChangeGraph(root).packages.map(({ name }) => name)
    assert.deepEqual(packages(), [])
    git("add", "-f", "--", generated)
    assert.deepEqual(packages(), ["generated"])
  }))

test("browser import checking ignores generated entry points", () =>
  repo(({ root, git, put }) => {
    const generated = "tests/browser/generated.ts"
    put(".gitignore", `/${generated}\n`)
    put(generated, 'import { missing } from "./missing.ts"\nexport const value = missing\n')
    put("tests/browser/source.ts", "export {}\n")
    const check = () => spawnSync(process.execPath, ["tooling/ci/browser-imports.mjs", root], { encoding: "utf8" })
    const clean = check()
    assert.equal(clean.status, 0, clean.stderr)
    git("add", "-f", "--", generated)
    const dirty = check()
    assert.equal(dirty.status, 1, dirty.stderr)
    assert.match(dirty.stderr, /generated\.ts.*missing\.ts/)
  }))

const copied = (root, file) => {
  const target = path.join(root, file)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(file, target)
}
const cli = (root, file, ...args) => spawnSync(process.execPath, [file, ...args], { cwd: root, encoding: "utf8" })

test("the lint rule runner ignores generated tests", () =>
  repo(({ root, git, put }) => {
    const generated = `${plugin}/rules/generated.test.js`
    const runner = `${plugin}/run-tests.js`
    copied(root, runner)
    copied(root, "tooling/shared/git-files.mjs")
    put(".gitignore", `/${generated}\n`)
    put(generated, "process.exitCode = 42\n")
    assert.equal(cli(root, runner).status, 0)
    git("add", "-f", "--", generated)
    assert.equal(cli(root, runner).status, 1)
  }))

test("the boundary fixture runner ignores generated fixtures", () =>
  repo(({ root, git, put }) => {
    const fixture = "tooling/boundary-fixtures/sample"
    const generated = "tooling/boundary-fixtures/generated/expect.json"
    const runner = "tooling/boundaries/check-boundaries.mjs"
    copied(root, runner)
    copied(root, "tooling/shared/git-files.mjs")
    fs.symlinkSync(path.resolve("node_modules"), path.join(root, "node_modules"), "dir")
    put(".gitignore", `/${generated}\n/node_modules/\n`)
    put(`${fixture}/expect.json`, '{"code":"TS2322"}')
    put(`${fixture}/tsconfig.json`, '{"files":["test.ts"]}')
    put(`${fixture}/test.ts`, 'const item: number = "wrong"\n')
    put(generated, '{"code":"TS2322"}')
    const clean = cli(root, runner)
    assert.equal(clean.status, 0, clean.stderr)
    git("add", "-f", "--", generated)
    const dirty = cli(root, runner)
    assert.equal(dirty.status, 1, dirty.stderr)
    assert.match(dirty.stderr, /generated: missing TS2322/)
  }))

test("a boundary fixture fails when a line it lists compiles", () =>
  repo(({ root, git, put }) => {
    const fixture = "tooling/boundary-fixtures/sample"
    const runner = "tooling/boundaries/check-boundaries.mjs"
    copied(root, runner)
    copied(root, "tooling/shared/git-files.mjs")
    fs.symlinkSync(path.resolve("node_modules"), path.join(root, "node_modules"), "dir")
    put(".gitignore", "/node_modules/\n")
    put(`${fixture}/tsconfig.json`, '{"files":["test.ts"]}')
    put(`${fixture}/test.ts`, 'const wrong: number = "wrong"\nconst right: number = 1\n')
    put(`${fixture}/expect.json`, '{"code":"TS2322","lines":[1]}')
    git("add", "-f", "--", fixture)
    const each = cli(root, runner)
    assert.equal(each.status, 0, each.stderr)
    put(`${fixture}/expect.json`, '{"code":"TS2322","lines":[1,2]}')
    const compiled = cli(root, runner)
    assert.equal(compiled.status, 1, compiled.stderr)
    assert.match(compiled.stderr, /sample: line 2 compiled, expected an error on each/)
    put("tooling/elsewhere.ts", 'export const one: number = 1\nexport const wrong: number = "wrong"\n')
    put(`${fixture}/tsconfig.json`, '{"files":["test.ts","../../elsewhere.ts"]}')
    git("add", "-f", "--", "tooling/elsewhere.ts")
    const elsewhere = cli(root, runner)
    assert.equal(elsewhere.status, 1, elsewhere.stderr)
    assert.match(elsewhere.stderr, /sample: line 2 compiled, expected an error on each/)
  }))

test("workflow lint ignores generated workflows", () =>
  repo(({ root, git, put }) => {
    const generated = ".github/workflows/generated.yml"
    const runner = "tooling/ci/actionlint.mjs"
    copied(root, runner)
    copied(root, "tooling/shared/git-files.mjs")
    copied(root, "tooling/shared/failed-tests.mjs")
    fs.symlinkSync(path.resolve("node_modules"), path.join(root, "node_modules"), "dir")
    put(".gitignore", `/${generated}\n/node_modules/\n`)
    put(
      ".github/workflows/check.yml",
      "on: push\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - run: true\n",
    )
    put(generated, "broken: [\n")
    const clean = cli(root, runner)
    assert.equal(clean.status, 0, clean.stdout + clean.stderr)
    git("add", "-f", "--", generated)
    const dirty = cli(root, runner)
    assert.equal(dirty.status, 1, dirty.stdout + dirty.stderr)
    assert.match(dirty.stdout + dirty.stderr, /generated\.yml/)
  }))

test("pack boundaries ignore generated manifests and TypeScript", () =>
  repo(async ({ root, git, put }) => {
    const generated = "apps/one/src/generated"
    const source = `${generated}/extra.ts`
    const pack = `${generated}/pack.yml`
    const manifest = `${generated}/package.json`
    put(".gitignore", `/${generated}/\n`)
    put("packwerk.yml", 'include: ["apps/*/src/**/*.ts"]\n')
    put("apps/one/src/kept.ts", "export const kept = 1\n")
    put(source, 'import "./missing.ts"\n')
    put(pack, "layer: unlisted\n")
    put(manifest, '{"name":"generated"}')
    const clean = await loadWorkspace(root)
    assert.deepEqual(clean.files, ["apps/one/src/kept.ts"])
    assert.deepEqual(clean.packs, [])
    git("add", "-f", "--", source, pack, manifest)
    const staged = await loadWorkspace(root)
    assert.ok(staged.files.includes(source))
    assert.ok(
      staged.packs.some(({ name }) => name === generated) || staged.problems.some((item) => item.includes(pack)),
    )
  }))

test("replay coverage ignores generated topics and tests", () =>
  repo(({ root, git, put }) => {
    const generated = "tests/generated.test.ts"
    put(".gitignore", `/${generated}\n/specs/generated/\n`)
    put("specs/known/Known.tla", "")
    put("specs/generated/Generated.tla", "")
    put(generated, 'specGraph("known", "Known")')
    assert.deepEqual(replays(root, {}), [{ name: "known", by: [], reason: null }])
    git("add", "-f", "--", generated)
    assert.deepEqual(replays(root, {}), [{ name: "known", by: [generated], reason: null }])
  }))

detected("spec drift ignores generated coverage metadata", "specs/demo/covers.json", "{}", (root) =>
  coveredSpecs(root).includes("demo"),
)

test("the model checker ignores generated topics", () =>
  repo(({ root, git, put }) => {
    const module = "specs/generated/Generated.tla"
    const config = "specs/generated/Generated.cfg"
    put(".gitignore", "/specs/generated/\n")
    put(module, "")
    put(config, "")
    assert.deepEqual(topics(root), [])
    git("add", "-f", "--", module, config)
    assert.equal(topics(root)[0]?.name, "generated")
  }))
