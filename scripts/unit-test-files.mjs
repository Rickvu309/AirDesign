import fs from "node:fs"
import path from "node:path"
import { readCarried } from "./carried-seconds.mjs"
import { worktreeFiles } from "./git-files.mjs"

const unitGlobs = [
  "apps/**/*.test.ts",
  "apps/**/*.test.tsx",
  "packages/**/*.test.ts",
  "tests/**/*.test.ts",
  "tooling/*/src/**/*.test.ts",
  ".agents/skills/**/*.test.mjs",
]

export const testFilesByProject = (root) => {
  const files = { unit: [], api: [], render: [] }
  for (const file of worktreeFiles(
    root,
    unitGlobs.map((glob) => `:(glob)${glob}`),
  )) {
    if (!unitGlobs.some((glob) => path.posix.matchesGlob(file, glob))) continue
    if (file.split("/").some((part) => part === "node_modules" || part === "dist")) continue
    if (file.startsWith("apps/api/")) {
      if (file.endsWith(".test.ts")) files.api.push(file)
    } else if (file.startsWith("packages/render/")) {
      files.render.push(file)
    } else if (!file.startsWith("tests/browser/")) {
      files.unit.push(file)
    }
  }
  return files
}

export const unitTestFiles = (root) => Object.values(testFilesByProject(root)).flat().sort()

export const unitTestsIn = (folders, files = unitTestFiles(path.resolve(import.meta.dirname, ".."))) =>
  folders === "all" ? files : files.filter((file) => folders.some((folder) => file.startsWith(folder)))

export const unitSecondsFile = "tests/unit-seconds.json"

export const readUnitSeconds = (root) => JSON.parse(fs.readFileSync(`${root}/${unitSecondsFile}`, "utf8"))

export const shardUnitSeconds = (root, env = process.env) => ({ ...readUnitSeconds(root), ...readCarried("unit", env) })
