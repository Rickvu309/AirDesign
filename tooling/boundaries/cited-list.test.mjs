import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import YAML from "yaml"
import { worktreeFiles } from "../shared/git-files.mjs"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const files = worktreeFiles(root)
const folders = new Set(
  files.flatMap((file) => {
    const parts = file.split("/")
    return parts.slice(1).map((_, at) => parts.slice(0, at + 1).join("/"))
  }),
)
const tops = [...new Set(files.map((file) => file.split("/")[0]))].filter((top) => folders.has(top))
const repoPath = new RegExp(
  String.raw`(?<![\w./-])((?:${tops.map((top) => top.replaceAll(".", "\\.")).join("|")})/[\w./@-]*\w)`,
  "g",
)
const globs = YAML.parse(fs.readFileSync(path.join(root, "packwerk.yml"), "utf8")).cited
const cited = (file) => globs.some((glob) => path.posix.matchesGlob(file, glob))
const scripts = files.filter((file) => /^(?:scripts|tooling\/[^/]+)\/[^/]+\.mjs$/.test(file))

const configs = [
  "package.json",
  "vitest.config.mts",
  ".claude/settings.json",
  ".github/workflows/*.yml",
  ".github/actions/*/action.yml",
]

const unreal = (text, known = new Set(files)) =>
  [...new Set([...text.matchAll(repoPath)].map(([, cites]) => cites))].filter(
    (cites) => !/[*{]/.test(cites) && !known.has(cites) && !folders.has(cites),
  )

same(
  "a path that names no tracked file or folder is found",
  unreal(
    'const a = "tooling/boundaries/cited-list.test.mjs"\nconst b = "packages/x/src/y.test.ts"\nconst c = "packages/*/src"\n',
  ),
  ["packages/x/src/y.test.ts"],
)

same(
  "every script and config on packwerk.yml's cited list names only real paths, so a move rewrites only real references",
  [...scripts, ...files.filter((file) => configs.some((glob) => path.posix.matchesGlob(file, glob)))]
    .filter(cited)
    .map((file) => [file, unreal(fs.readFileSync(path.join(root, file), "utf8"))])
    .filter(([, missing]) => missing.length > 0),
  [],
)

const named = globs.flatMap((glob) => /\{([\w.,-]+)\}\.test\.mjs$/.exec(glob)?.[1].split(",") ?? [])
same(
  "every test the cited list names by name is a tracked test in scripts or a tooling folder, so a moved test stays cited",
  named.filter(
    (name) =>
      !files.some(
        (file) =>
          new RegExp(`^(?:scripts|tooling/[^/]+)/${name.replaceAll(".", "\\.")}\\.test\\.mjs$`).test(file) &&
          cited(file),
      ),
  ),
  [],
)

const listed = [
  "tooling/shared/failed-tests.test.mjs",
  "tooling/land-follow/land-report.test.mjs",
  "tooling/boundaries/doom-never-knows.test.mjs",
  "tooling/check/git-source-checks.test.mjs",
  "tooling/land-recheck/premerge-recheck.test.mjs",
  "tooling/land-recheck/verdict-guard.test.mjs",
  "tooling/red-main/red-main-drill.mjs",
  "tooling/gate/gate-block-scope.mjs",
  "tooling/check/check-steps.mjs",
  "tooling/specs/spec-halves.test.mjs",
]
same(
  "every file this test names is tracked, so a move updates it here",
  listed.filter((file) => !files.includes(file)),
  [],
)

for (const fixtures of [
  "tooling/shared/failed-tests.test.mjs",
  "tooling/land-follow/land-report.test.mjs",
  "tooling/boundaries/doom-never-knows.test.mjs",
  "tooling/check/git-source-checks.test.mjs",
  "tooling/land-recheck/premerge-recheck.test.mjs",
  "tooling/land-recheck/verdict-guard.test.mjs",
  "tooling/red-main/red-main-drill.mjs",
]) {
  same(`${fixtures} holds paths as data and stays off the cited list`, cited(fixtures), false)
}
for (const reference of [
  "tooling/gate/gate-block-scope.mjs",
  "tooling/check/check-steps.mjs",
  "tooling/specs/spec-halves.test.mjs",
  ...configs.flatMap((glob) => files.filter((file) => path.posix.matchesGlob(file, glob))),
]) {
  same(`${reference} names real paths and follows a move`, cited(reference), true)
}

console.log("cited-list tests passed")
