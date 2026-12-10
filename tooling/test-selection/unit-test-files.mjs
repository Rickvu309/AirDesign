import fs from "node:fs"
import path from "node:path"
import { worktreeFiles } from "../shared/git-files.mjs"

const unitGlobs = [
  "apps/**/*.test.ts",
  "apps/**/*.test.tsx",
  "packages/**/*.test.ts",
  "tests/**/*.test.ts",
  "tooling/*/src/**/*.test.ts",
  "tooling/*/tasks/**/*.test.ts",
  ".agents/skills/**/*.test.mjs",
]

export const projectOf = (file) => {
  if (!unitGlobs.some((glob) => path.posix.matchesGlob(file, glob))) return undefined
  if (file.split("/").some((part) => part === "node_modules" || part === "dist")) return undefined
  if (file.startsWith("apps/api/")) return file.endsWith(".test.ts") ? "api" : undefined
  if (file.startsWith("packages/render/")) return "render"
  return file.startsWith("tests/browser/") ? undefined : "unit"
}

export const testFilesByProject = (
  root,
  files = worktreeFiles(
    root,
    unitGlobs.map((glob) => `:(glob)${glob}`),
  ),
) => {
  const byProject = { unit: [], api: [], render: [] }
  for (const file of files) {
    const project = projectOf(file)
    if (project !== undefined) byProject[project].push(file)
  }
  return byProject
}

export const unitTestFiles = (root) => Object.values(testFilesByProject(root)).flat().sort()

export const unitTestsIn = (folders, files = unitTestFiles(path.resolve(import.meta.dirname, "..", ".."))) =>
  folders === "all" ? files : files.filter((file) => folders.some((folder) => file.startsWith(folder)))

export const unitSecondsFile = "tests/unit-seconds.json"

export const readUnitSeconds = (root) => JSON.parse(fs.readFileSync(`${root}/${unitSecondsFile}`, "utf8"))
