import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { changedFiles, worktreeFiles } from "../shared/git-files.mjs"
import { rawExtensions, rawFindings } from "./rules/no-raw.js"
import { scanSource, scannedExtensions } from "./scan-comments.js"
import { glossaryFindings, nameFindings, wordExtensions, wordFindings } from "./scan-names.js"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const lintPaths = ["apps", "packages", "scripts", "tests", "tooling", "playwright.config.ts", "vitest.config.mts"]
const wordPaths = ["AGENTS.md", "CHECKS.md", "COMMANDS.md", ".github", "specs", "metrics.json", "package.json"]
const skipDirectories = new Set(["node_modules", "dist"])

const pnpm = (args, cwd = root) =>
  new Promise((resolve) => {
    const child = spawn("pnpm", args, { cwd, env: process.env })
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (chunk) => (stdout += chunk))
    child.stderr.on("data", (chunk) => (stderr += chunk))
    child.on("error", (error) => resolve({ status: 1, stdout, stderr: `${stderr}${error.message}\n` }))
    child.on("close", (status) => resolve({ status: status ?? 1, stdout, stderr }))
  })

const onCi = process.env.CI === "true" || process.env.CI === "1"
const threads = onCi ? [] : ["--threads", String(Math.min(8, os.availableParallelism()))]
const configNames = [".oxlintrc.json", "oxlintrc.json", ".oxlintrc.jsonc", "oxlint.config.ts"]

const workspaceFolders = () => {
  const workspace = path.join(root, "pnpm-workspace.yaml")
  if (!fs.existsSync(workspace)) return undefined
  const [, list = ""] = fs.readFileSync(workspace, "utf8").split(/^packages:\s*$/m)
  const globs = [...list.split(/^\S/m)[0].matchAll(/^\s+-\s+["']?([^"'\s]+)\/\*["']?\s*$/gm)].map(([, glob]) => glob)
  return globs.flatMap((glob) =>
    fs.existsSync(path.join(root, glob))
      ? fs
          .readdirSync(path.join(root, glob), { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, glob, entry.name, "package.json")))
          .map((entry) => `${glob}/${entry.name}`)
      : [],
  )
}

const workspacePasses = (folders) => {
  const plain = []
  const own = []
  for (const folder of folders) {
    const lint = JSON.parse(fs.readFileSync(path.join(root, folder, "package.json"), "utf8")).scripts?.lint
    if (lint === undefined) continue
    if (lint !== "oxlint") own.push(pnpm(["run", "lint"], path.join(root, folder)))
    else if (configNames.some((name) => fs.existsSync(path.join(root, folder, name))))
      own.push(pnpm(["exec", "oxlint", ...threads], path.join(root, folder)))
    else plain.push(folder)
  }
  return [...(plain.length > 0 ? [pnpm(["exec", "oxlint", ...threads, ...plain])] : []), ...own]
}

const typedConfig = "tooling/oxlint-plugin-airdesign/type-aware.json"
const typedFile = (file) =>
  /^(apps|packages)\/[^/]+\/src\/.+\.tsx?$/u.test(file) &&
  !/\.(test|spec)\.tsx?$|\.d\.ts$/u.test(file) &&
  !file.split("/").some((part) => part === "testing" || part === "tests")

const changedTyped = () => {
  try {
    const base = execFileSync("git", ["merge-base", "origin/main", "HEAD"], { cwd: root, encoding: "utf8" }).trim()
    return changedFiles(root, base, { untracked: true }).filter(
      (file) => typedFile(file) && fs.existsSync(path.join(root, file)),
    )
  } catch {
    return ["apps", "packages"]
  }
}

const typedPaths = onCi || process.argv.includes("--all") ? ["apps", "packages"] : changedTyped()

const folders = workspaceFolders()
const passes = [
  ...(folders === undefined ? [] : workspacePasses(folders)),
  pnpm(["exec", "oxlint", ...threads, "--config", "tooling/oxlint-plugin-airdesign/oxlintrc.json", ...lintPaths]),
  ...(typedPaths.length > 0
    ? [pnpm(["exec", "oxlint", "--type-aware", ...threads, "--config", typedConfig, ...typedPaths])]
    : []),
]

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

const linted = await Promise.all(passes)
for (const pass of linted) {
  process.stdout.write(pass.stdout)
  process.stderr.write(pass.stderr)
}
for (const item of warnings) console.error(`warning ${item}`)
for (const item of hits) console.error(item)
const failed = linted.find((pass) => pass.status !== 0)
if (failed) process.exit(failed.status)
if (hits.length > 0) process.exit(1)
