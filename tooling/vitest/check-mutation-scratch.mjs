import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fixtureGit } from "../shared/fixture-git.mjs"

const root = path.resolve(import.meta.dirname, "..", "..")

export const scratchProject = (name) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true })
    fs.writeFileSync(path.join(folder, file), text)
  }
  const git = (...args) => execFileSync("git", args, { cwd: folder, encoding: "utf8", env: fixtureGit() })
  const commit = (message) => {
    git("add", "-A")
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", message)
  }
  fs.symlinkSync(path.join(root, "node_modules"), path.join(folder, "node_modules"))
  write(".gitignore", "node_modules\n.stryker-tmp\n")
  write(
    "vitest.config.mjs",
    'export default { test: { include: JSON.parse(process.env.AIRDESIGN_MUTATION_TESTS ?? "[]") } }\n',
  )
  git("init", "-q", "-b", "main")
  const said = []
  const options = (select, more = {}) => ({
    cwd: folder,
    folders: [path.posix.join("packages", "core", "src")],
    select,
    configFile: "vitest.config.mjs",
    concurrency: 2,
    say: (line) => said.push(line),
    ...more,
  })
  const record = (scores) =>
    write(
      "metrics.json",
      `${JSON.stringify(
        Object.fromEntries(
          Object.entries(scores).map(([file, now]) => [`mutation-score ${file}`, { now, goal: 100, better: "higher" }]),
        ),
      )}\n`,
    )
  const testsBeside = (files) => files.map((file) => file.replace(/\.ts$/, ".test.ts"))
  return {
    folder,
    write,
    git,
    commit,
    said,
    options,
    record,
    testsBeside,
    remove: () => fs.rmSync(folder, { recursive: true, force: true }),
  }
}

export const vitestTest = (name, from, cases) =>
  `import { expect, test } from "vitest"\nimport { ${name} } from "${from}"\n${cases.map(([input, output]) => `test("${name}(${input})", () => expect(${name}(${input})).toBe(${output}))`).join("\n")}\n`

export const sign = 'export const sign = (x: number) => (x > 0 ? "up" : "down")\n'

export const signCases = [
  ["1", '"up"'],
  ["0", '"down"'],
  ["-1", '"down"'],
]
