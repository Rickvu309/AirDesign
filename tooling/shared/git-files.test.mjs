import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fixtureGit } from "./fixture-git.mjs"
import { changedFiles, worktreeFiles } from "./git-files.mjs"

const root = fs.mkdtempSync(path.join(os.tmpdir(), "git-files-"))
try {
  const git = (...args) => execFileSync("git", args, { cwd: root, env: fixtureGit() })
  const put = (file, contents = "source") => fs.writeFileSync(path.join(root, file), contents)
  git("init", "-q")
  git("config", "core.excludesFile", path.join(root, "global-ignore"))
  put("global-ignore", "*.global\n")
  fs.appendFileSync(path.join(root, ".git/info/exclude"), "*.local\n")
  fs.mkdirSync(path.join(root, "app"))
  put("app/.gitignore", "*.generated\n")
  put("app/output.generated")
  put("app/output.local")
  put("app/output.global")
  put("app/kept.generated")
  put("app/removed.ts")
  put("app/space and\nnewline.ts")
  put("app/new.ts")
  git("add", "-f", "--", "app/kept.generated")
  git("add", "--", "app/removed.ts", "app/space and\nnewline.ts")
  fs.rmSync(path.join(root, "app/removed.ts"))
  put("app/kept.generated", "unstaged change")
  assert.deepEqual(worktreeFiles(root, ["app"]), [
    "app/.gitignore",
    "app/kept.generated",
    "app/new.ts",
    "app/space and\nnewline.ts",
  ])
  assert.deepEqual(worktreeFiles(root, [":(glob)app/*.ts"]), ["app/new.ts", "app/space and\nnewline.ts"])
} finally {
  fs.rmSync(root, { recursive: true, force: true })
}

const moves = fs.mkdtempSync(path.join(os.tmpdir(), "git-files-moves-"))
try {
  const git = (...args) => execFileSync("git", args, { cwd: moves, encoding: "utf8", env: fixtureGit() }).trim()
  const put = (file, contents) => fs.writeFileSync(path.join(moves, file), contents)
  git("init", "-q")
  git("config", "user.email", "a@b.c")
  git("config", "user.name", "a")
  put("old.ts", "line\n".repeat(40))
  put("kept.ts", "kept\n")
  git("add", "-A")
  git("commit", "-q", "-m", "base")
  const base = git("rev-parse", "HEAD")
  git("mv", "old.ts", "new.ts")
  fs.appendFileSync(path.join(moves, "new.ts"), "grown\n")
  put("loose.ts", "untracked\n")
  assert.deepEqual(changedFiles(moves, base).toSorted(), ["new.ts", "old.ts"], "a move lists both its paths")
  assert.deepEqual(changedFiles(moves, base, { only: "AM" }), ["new.ts"], "a moved file counts as added")
  assert.deepEqual(
    changedFiles(moves, base, { untracked: true }).toSorted(),
    ["loose.ts", "new.ts", "old.ts"],
    "untracked files join only when asked",
  )
  git("commit", "-q", "-m", "move")
  assert.deepEqual(changedFiles(moves, base, { to: "HEAD" }).toSorted(), ["new.ts", "old.ts"])
  assert.deepEqual(changedFiles(moves, base, { paths: ["old.ts"] }), ["old.ts"])
} finally {
  fs.rmSync(moves, { recursive: true, force: true })
}
