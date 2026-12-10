import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"
import { hostingFaults, readByPlatform } from "./hosting-files.mjs"

const planted = (files) => {
  const repo = mkdtempSync(path.join(tmpdir(), "hosting-files-"))
  try {
    execFileSync("git", ["init", "-q"], { cwd: repo })
    for (const file of files) {
      mkdirSync(path.join(repo, path.dirname(file)), { recursive: true })
      writeFileSync(path.join(repo, file), "FROM node\n")
    }
    return hostingFaults(worktreeFiles(repo))
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

for (const name of readByPlatform) {
  for (const folder of ["", "apps/api/"]) {
    const faults = planted([`${folder}${name}`])
    assert.equal(faults.length, 1, `${folder}${name} is refused`)
    assert.match(faults[0], new RegExp(`^${folder}${name}: the hosting platform reads`))
    assert.match(faults[0], /self-host\./)
  }
}

assert.equal(planted(["dockerfile"]).length, 1, "a Dockerfile in any case is refused")
assert.equal(planted(["DOCKERFILE"]).length, 1, "a Dockerfile in any case is refused")
assert.deepEqual(
  planted([
    "self-host.Dockerfile",
    "self-host.Dockerfile.dockerignore",
    "tests/fixtures/Dockerfile",
    "tooling/release/Dockerfile",
    "apps/web/Dockerfile",
    "apps/api/src/Procfile",
    ".railway/railway.ts",
  ]),
  [],
  "self-host names and files outside the root and apps/api pass",
)

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const run = spawnSync(process.execPath, [path.join(root, "tooling/source-checks/hosting-files.mjs")], {
  cwd: root,
  encoding: "utf8",
})
assert.equal(run.status, 0, run.stderr)

console.log("hosting-files tests passed")
