import { readFile } from "node:fs/promises"
import { execFile } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../../scripts/git-files.mjs"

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
      [tsc, "-p", directory, "--pretty", "false", "--noEmit"],
      { encoding: "utf8", cwd: root, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => resolve({ status: error ? (error.code ?? 1) : 0, stdout, stderr }),
    ),
  )

const results = await Promise.all(
  names.map(async (name) => {
    const directory = path.join(fixturesDir, name)
    const expected = JSON.parse(await readFile(path.join(directory, "expect.json"), "utf8"))
    return { name, code: expected.code, result: await compile(directory) }
  }),
)

let failed = false

for (const { name, code, result } of results) {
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
  console.log(`${name}: ${code}`)
}

if (failed) {
  process.exit(1)
}
