import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  allowFullUnitVariable,
  localMaxWorkers,
  localUnitFileLimit,
  localVitestMaxWorkers,
  localVitestRefusal,
} from "./local-vitest-guard.mjs"

const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${name}\nactual:   ${JSON.stringify(actual)}\nexpected: ${JSON.stringify(expected)}`)
  }
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const inventory = [
  "apps/api/src/oauth.test.ts",
  "apps/api/src/templates.test.ts",
  "apps/web/src/editor/slide-intents.test.ts",
  "apps/web/src/editor/use-pictures.test.ts",
  "packages/agent/src/kit-copy.test.ts",
  "packages/agent/src/skill-tools.test.ts",
  "packages/agent/src/taste-fitness.test.ts",
  "packages/doom/src/media-bytes.test.ts",
  "packages/doom/src/undo.test.ts",
  "packages/taste/src/block-glyphs/a.test.ts",
  "packages/taste/src/block-glyphs/b.test.ts",
  "packages/taste/src/block-style-switch/compare.test.ts",
  "packages/taste/src/block-style-switch/formats.test.ts",
  "packages/taste/src/blocks.test.ts",
]

const check = (args, { env = {}, cwd = root, entry = path.join(root, "node_modules/vitest/vitest.mjs") } = {}) =>
  localVitestRefusal({
    root,
    files: inventory,
    argv: [process.execPath, entry, ...args],
    env,
    cwd,
  })

same("local maxWorkers defaults to 4 off CI", localVitestMaxWorkers({}), localMaxWorkers)
same("CI leaves maxWorkers unbounded", localVitestMaxWorkers({ CI: "true" }), undefined)
same("CI=1 leaves maxWorkers unbounded", localVitestMaxWorkers({ CI: "1" }), undefined)
same("explicit opt-in leaves maxWorkers unbounded", localVitestMaxWorkers({ [allowFullUnitVariable]: "1" }), undefined)

for (const [label, args, kind] of [
  ["bare pnpm test:unit (text-audit eval 2026-12-04)", ["run"], "full"],
  ["bare vitest watch with no files", [], "full"],
  ["final2 full suite with --maxWorkers=10", ["run", "--maxWorkers=10"], "workers"],
  ["explicit --maxWorkers 8 on a single file", ["run", "--maxWorkers", "8", "apps/api/src/oauth.test.ts"], "workers"],
  [
    "percentage --maxWorkers=50% on a single file",
    ["run", "--maxWorkers=50%", "apps/api/src/oauth.test.ts"],
    "workers",
  ],
  ["--changed without explicit file filters", ["run", "--changed", "origin/main"], "full"],
  ["--project api without explicit file filters", ["run", "--project", "api"], "full"],
  ["root dot filter", ["run", "."], "broad"],
  [
    "multi-package run (airdesign-p46376 2026-12-04)",
    ["run", "packages/agent", "packages/doom", "packages/taste"],
    "folder",
  ],
  ["single package folder (blocks brief)", ["run", "packages/taste"], "folder"],
  ["nested slow folder (final2 check6)", ["run", "packages/taste/src/block-style-switch/"], "folder"],
  ["apps/web/src folder (templates brief)", ["run", "apps/web/src"], "folder"],
  ["broad substring matching over limit", ["run", "packages/"], "folder"],
  ["broad regex matching over limit", ["run", ".*\\.test\\.ts"], "broad"],
  ["more explicit files than the local file limit", ["run", ...inventory.slice(0, localUnitFileLimit + 1)], "broad"],
]) {
  const refusal = check(args)
  same(`refuses ${label}`, refusal?.kind, kind)
  same(`refusal names pnpm gate or pnpm land for ${label}`, /pnpm gate|pnpm land/.test(refusal?.message ?? ""), true)
}

for (const [label, args, options] of [
  ["one explicit test file", ["run", "apps/api/src/templates.test.ts"]],
  ["one file with line number and -t pattern", ["run", "apps/api/src/templates.test.ts:42", "-t", "shares"]],
  [
    "three explicit test files with --maxWorkers=4",
    [
      "run",
      "--maxWorkers=4",
      "packages/agent/src/skill-tools.test.ts",
      "packages/agent/src/kit-copy.test.ts",
      "packages/agent/src/taste-fitness.test.ts",
    ],
  ],
  ["short unique test filename", ["run", "templates.test.ts"]],
  ["relative path from package cwd", ["run", "src/undo.test.ts"], { cwd: path.join(root, "packages/doom") }],
  ["vitest list used by gate and prove", ["list", "--filesOnly", "--changed", "origin/main", "packages/doom/"]],
  [
    "programmatic createVitest from selected-unit-tests",
    [],
    { entry: path.join(root, "scripts/selected-unit-tests.mjs") },
  ],
  ["full run on CI=true", ["run"], { env: { CI: "true" } }],
  ["full run with explicit opt-in env", ["run", "--maxWorkers=10"], { env: { [allowFullUnitVariable]: "1" } }],
]) {
  same(`allows ${label}`, check(args, options), undefined)
}

const vitestBin = path.join(root, "node_modules/vitest/vitest.mjs")
const cleanEnv = { ...process.env }
delete cleanEnv.CI
delete cleanEnv[allowFullUnitVariable]

const fullRun = spawnSync(process.execPath, [vitestBin, "run"], {
  cwd: root,
  env: cleanEnv,
  encoding: "utf8",
  timeout: 15_000,
})
same("real vitest run without files exits non-zero locally", fullRun.status !== 0, true)
same(
  "real vitest run refusal explains how to run tests",
  `${fullRun.stdout}${fullRun.stderr}`.includes("GitHub CI"),
  true,
)

const folderRun = spawnSync(process.execPath, [vitestBin, "run", "packages/agent", "packages/taste"], {
  cwd: root,
  env: cleanEnv,
  encoding: "utf8",
  timeout: 15_000,
})
same("real multi-package vitest run exits non-zero locally", folderRun.status !== 0, true)
same(
  "real multi-package refusal names the folder",
  `${folderRun.stdout}${folderRun.stderr}`.includes("packages/agent"),
  true,
)

const listRun = spawnSync(
  process.execPath,
  [vitestBin, "list", "--filesOnly", "packages/doom/src/media-bytes.test.ts"],
  {
    cwd: root,
    env: cleanEnv,
    encoding: "utf8",
    timeout: 30_000,
  },
)
same("real vitest list still works locally", listRun.status, 0)
console.log("local-vitest-guard: all cases passed")
