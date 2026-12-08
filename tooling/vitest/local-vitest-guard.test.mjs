import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import {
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

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

const inventory = [
  "apps/api/src/oauth.test.ts",
  "apps/api/src/templates.test.ts",
  "apps/web/src/editor/slide-intents.test.ts",
  "apps/web/src/editor/use-pictures.test.ts",
  "packages/agent/src/kit-copy.test.ts",
  "packages/agent/src/skill-tools.test.ts",
  "packages/agent/src/taste-fitness.test.ts",
  "packages/doom/src/media/media-bytes.test.ts",
  "packages/doom/src/tests/undo.test.ts",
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
same(
  "bare CI=true without GITHUB_ACTIONS keeps maxWorkers capped",
  localVitestMaxWorkers({ CI: "true" }),
  localMaxWorkers,
)
same(
  "old AIRDESIGN_ALLOW_FULL_UNIT env var keeps maxWorkers capped",
  localVitestMaxWorkers({ AIRDESIGN_ALLOW_FULL_UNIT: "1" }),
  localMaxWorkers,
)
same(
  "GitHub Actions CI leaves maxWorkers unbounded",
  localVitestMaxWorkers({ CI: "true", GITHUB_ACTIONS: "true" }),
  undefined,
)
same(
  "GitHub Actions CI=1 leaves maxWorkers unbounded",
  localVitestMaxWorkers({ CI: "1", GITHUB_ACTIONS: "true" }),
  undefined,
)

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
  same(
    `refusal never prints an env bypass for ${label}`,
    /AIRDESIGN_ALLOW_FULL_UNIT|GITHUB_ACTIONS|\bCI=/i.test(refusal?.message ?? ""),
    false,
  )
}

for (const [label, args, env, kind] of [
  [
    "removed AIRDESIGN_ALLOW_FULL_UNIT bypass (templates-make 2026-12-04)",
    ["run", "packages/doom", "packages/taste"],
    { AIRDESIGN_ALLOW_FULL_UNIT: "1" },
    "folder",
  ],
  [
    "removed AIRDESIGN_ALLOW_FULL_UNIT bypass with --maxWorkers=10 (final2 2026-12-04)",
    ["run", "--maxWorkers=10"],
    { AIRDESIGN_ALLOW_FULL_UNIT: "1" },
    "workers",
  ],
  ["spoofed CI=true without GITHUB_ACTIONS", ["run"], { CI: "true" }, "full"],
]) {
  same(`refuses ${label}`, check(args, { env })?.kind, kind)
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
    { entry: path.join(root, "tooling/test-selection/selected-unit-tests.mjs") },
  ],
  ["full run on GitHub Actions CI", ["run"], { env: { CI: "true", GITHUB_ACTIONS: "true" } }],
  [
    "full run on GitHub Actions CI with --maxWorkers=10",
    ["run", "--maxWorkers=10"],
    { env: { CI: "true", GITHUB_ACTIONS: "true" } },
  ],
]) {
  same(`allows ${label}`, check(args, options), undefined)
}

const vitestBin = path.join(root, "node_modules/vitest/vitest.mjs")
const cleanEnv = { ...process.env }
delete cleanEnv.CI
delete cleanEnv.GITHUB_ACTIONS
delete cleanEnv.AIRDESIGN_ALLOW_FULL_UNIT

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

const bypassRun = spawnSync(process.execPath, [vitestBin, "run", "packages/agent", "packages/taste"], {
  cwd: root,
  env: { ...cleanEnv, AIRDESIGN_ALLOW_FULL_UNIT: "1" },
  encoding: "utf8",
  timeout: 15_000,
})
same(
  "real multi-package run with old AIRDESIGN_ALLOW_FULL_UNIT=1 still exits non-zero locally",
  bypassRun.status !== 0,
  true,
)
same(
  "real multi-package refusal names the folder",
  `${bypassRun.stdout}${bypassRun.stderr}`.includes("packages/agent"),
  true,
)

const spoofedCiRun = spawnSync(process.execPath, [vitestBin, "run"], {
  cwd: root,
  env: { ...cleanEnv, CI: "true" },
  encoding: "utf8",
  timeout: 15_000,
})
same("real vitest run with spoofed CI=true still exits non-zero locally", spoofedCiRun.status !== 0, true)

const listRun = spawnSync(
  process.execPath,
  [vitestBin, "list", "--filesOnly", "packages/doom/src/media/media-bytes.test.ts"],
  {
    cwd: root,
    env: cleanEnv,
    encoding: "utf8",
    timeout: 30_000,
  },
)
same("real vitest list still works locally", listRun.status, 0)
console.log("local-vitest-guard: all cases passed")
