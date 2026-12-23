import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fixtureGit } from "../tooling/shared/fixture-git.mjs"
import { same } from "../tooling/shared/same.mjs"

const source = path.resolve(import.meta.dirname, "..")
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "hook-forwarders-"))
process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }))
const remote = path.join(folder, "remote.git")
const root = path.join(folder, "work")
const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: fixtureGit() })
const oldHook = (name) =>
  `#!/bin/sh\nscript="$(git rev-parse --show-toplevel)/scripts/${name}.mjs"\n[ -f "$script" ] || exit 0\nexec node "$script" "$@"\n`

git(folder, "init", "-q", "--bare", remote)
fs.mkdirSync(root)
for (const shared of ["scripts", "tooling"])
  fs.cpSync(path.join(source, shared), path.join(root, shared), {
    recursive: true,
    filter: (file) => !file.includes("node_modules"),
  })
fs.symlinkSync(path.join(source, "node_modules"), path.join(root, "node_modules"), "dir")
fs.writeFileSync(path.join(root, ".gitignore"), "node_modules\n")
git(root, "init", "-q", "-b", "main")
git(root, "config", "user.name", "Fixture")
git(root, "config", "user.email", "fixture@example.com")
git(root, "config", "commit.gpgsign", "false")
git(root, "remote", "add", "origin", remote)
for (const name of ["pre-push", "pre-commit"])
  fs.writeFileSync(path.join(root, ".git/hooks", name), oldHook(name), { mode: 0o755 })
fs.writeFileSync(path.join(root, "note.txt"), "one\n")
git(root, "add", "-A")
const committed = spawnSync("git", ["commit", "-qm", "Add a note"], { cwd: root, encoding: "utf8", env: fixtureGit() })
same("a hook in the old form runs the moved pre-commit through its forwarding file", committed.status, 0)
const push = spawnSync("git", ["push", "-q", "origin", "HEAD:refs/heads/scratch"], {
  cwd: root,
  encoding: "utf8",
  env: fixtureGit(),
})
same(
  "a hook in the old form still refuses an unstamped push from a checkout laid out after the move",
  [push.status === 0, push.stderr.includes("no gate passed on")],
  [false, true],
)

console.log("hook-forwarders tests passed")
