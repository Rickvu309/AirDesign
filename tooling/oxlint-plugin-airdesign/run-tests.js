import { spawn } from "node:child_process"
import path from "node:path"

import { worktreeFiles } from "../shared/git-files.mjs"

const root = path.resolve(import.meta.dirname, "../..")
const plugin = "tooling/oxlint-plugin-airdesign"
const files = worktreeFiles(root, [
  `:(glob)${plugin}/*.test.js`,
  `:(glob)${plugin}/rules/*.test.js`,
  `:(glob)${plugin}/rules/*/*.test.js`,
])

const run = (file) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [file], { cwd: root, env: process.env })
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    child.on("close", (status) => resolve({ status: status ?? 1, output }))
  })

let failed = false
for (const result of await Promise.all(files.map(run))) {
  process.stdout.write(result.output)
  if (result.status !== 0) failed = true
}
if (failed) process.exit(1)
