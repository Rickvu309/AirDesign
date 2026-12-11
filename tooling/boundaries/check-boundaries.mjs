import { readFile } from "node:fs/promises"
import { execFile } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const fixturesDir = path.join(root, "tooling/boundary-fixtures")
const tsc = path.join(root, "node_modules/typescript/bin/tsc")

const names = [
  ...new Set(
    worktreeFiles(root, ["tooling/boundary-fixtures"]).flatMap(
      (file) => file.match(/^tooling\/boundary-fixtures\/([^/]+)\//)?.[1] ?? [],
    ),
  ),
]

if (names.length === 0) {
  console.error("no boundary fixtures")
  process.exit(1)
}

const compile = (directory) =>
  new Promise((resolve) =>
    execFile(
      process.execPath,
      [tsc, "-p", path.relative(root, directory), "--pretty", "false", "--noEmit"],
      { encoding: "utf8", cwd: root, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => resolve({ status: error ? (error.code ?? 1) : 0, stdout, stderr }),
    ),
  )

const results = await Promise.all(
  names.map(async (name) => {
    const directory = path.join(fixturesDir, name)
    const expected = JSON.parse(await readFile(path.join(directory, "expect.json"), "utf8"))
    return { name, code: expected.code, lines: expected.lines ?? [], result: await compile(directory) }
  }),
)

let failed = false

const failedLines = (name, output) =>
  new Set(
    output
      .split("\n")
      .filter((line) => line.startsWith(`tooling/boundary-fixtures/${name}/`))
      .flatMap((line) => /\((\d+),\d+\): error TS\d+/u.exec(line)?.[1] ?? [])
      .map(Number),
  )

for (const { name, code, lines, result } of results) {
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`
  if (result.status === 0) {
    console.error(`${name}: compiled, expected ${code}`)
    failed = true
    continue
  }
  if (!new RegExp(`\\b${code}\\b`).test(output)) {
    console.error(`${name}: missing ${code}`)
    console.error(output.trim())
    failed = true
    continue
  }
  const failing = failedLines(name, output)
  const compiled = lines.filter((line) => !failing.has(line))
  if (compiled.length > 0) {
    console.error(`${name}: line ${compiled.join(", ")} compiled, expected an error on each`)
    failed = true
    continue
  }
  console.log(`${name}: ${code}`)
}

if (failed) {
  process.exit(1)
}
