import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../../scripts/git-files.mjs"
import { rawExtensions, rawFindings } from "./rules/no-raw.js"
import { scanSource, scannedExtensions } from "./scan-comments.js"
import { glossaryFindings, nameFindings, wordExtensions, wordFindings } from "./scan-names.js"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const lintPaths = ["apps", "packages", "scripts", "tests", "tooling", "playwright.config.ts", "vitest.config.mts"]
const wordPaths = ["AGENTS.md", "CHECKS.md", "COMMANDS.md", ".github", "specs", "metrics.json", "package.json"]
const skipDirectories = new Set(["node_modules", "dist"])

const oxlint = spawnSync(
  "pnpm",
  ["exec", "oxlint", "--config", "tooling/oxlint-plugin-airdesign/oxlintrc.json", ...lintPaths],
  { cwd: root, encoding: "utf8", env: process.env },
)

if (oxlint.stdout) process.stdout.write(oxlint.stdout)
if (oxlint.stderr) process.stderr.write(oxlint.stderr)
if (oxlint.error) {
  console.error(oxlint.error.message)
  process.exit(1)
}

const hits = glossaryFindings()
const warnings = []
for (const relative of worktreeFiles(root, [...lintPaths, ...wordPaths])) {
  if (relative.split("/").some((part) => skipDirectories.has(part))) continue
  const wordsOnly = wordPaths.some((entry) => relative === entry || relative.startsWith(`${entry}/`))
  hits.push(...nameFindings(relative))
  const extension = path.extname(relative).toLowerCase()
  const comment = !wordsOnly && scannedExtensions.has(extension)
  const raw = !wordsOnly && rawExtensions.has(extension)
  const words = scannedExtensions.has(extension) || rawExtensions.has(extension) || wordExtensions.has(extension)
  if (!words) continue
  const source = fs.readFileSync(path.join(root, relative), "utf8")
  warnings.push(...wordFindings(relative, source))
  if (comment) hits.push(...(await scanSource(relative, source)))
  if (raw) {
    for (const finding of rawFindings(relative, source)) {
      hits.push(`${relative}:${finding.line}: ${finding.message}`)
    }
  }
}

for (const item of warnings) console.error(`warning ${item}`)
for (const item of hits) console.error(item)
if ((oxlint.status ?? 1) !== 0) process.exit(oxlint.status ?? 1)
if (hits.length > 0) process.exit(1)
