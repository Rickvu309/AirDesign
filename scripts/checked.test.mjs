import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  fetchMainOnce,
  isChecked,
  knowsMain,
  seedIndex,
  stampChecked,
  uncheckedPushes,
  workingTree,
} from "./checked.mjs"
import { runGate } from "./gate.mjs"
import { installHooks } from "./install-hooks.mjs"

const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${name}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "checked-"))
process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }))
const configured = (key) => {
  try {
    return execFileSync("git", ["config", key], { encoding: "utf8" }).trim()
  } catch {
    return ""
  }
}
const identity =
  configured("user.email") === "" ? ["-c", "user.name=fixture", "-c", "user.email=fixture@example.com"] : []
const git = (cwd, ...args) => {
  const options = typeof args.at(-1) === "object" ? args.pop() : {}
  return execFileSync("git", [...identity, "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8",
    stdio: [options.input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    input: options.input,
  }).trim()
}
const root = path.join(folder, "repo")
const remote = path.join(folder, "remote.git")
fs.mkdirSync(path.join(root, "scripts"), { recursive: true })
git(folder, "init", "-q", "--bare", remote)
git(root, "init", "-q", "-b", "main")
const here = path.dirname(fileURLToPath(import.meta.url))
for (const name of ["checked.mjs", "pre-push.mjs"])
  fs.copyFileSync(path.join(here, name), path.join(root, "scripts", name))
fs.writeFileSync(path.join(root, ".gitignore"), "ignored.txt\n")
fs.writeFileSync(path.join(root, "a.txt"), "one")
git(root, "add", "-A")
git(root, "commit", "-q", "-m", "one")
git(root, "remote", "add", "origin", remote)

const zero = "0".repeat(40)
const head = () => git(root, "rev-parse", "HEAD")
same(
  "an unchecked commit is refused",
  uncheckedPushes(root, `refs/heads/main ${head()} refs/heads/main ${zero}\n`).length,
  1,
)
same("a deleted branch is not checked", uncheckedPushes(root, `(delete) ${zero} refs/heads/old ${head()}\n`), [])

const toHash = () => {
  const index = path.join(folder, "seed-index")
  const env = { ...process.env, GIT_INDEX_FILE: index }
  seedIndex(root, index, env)
  const dirty = execFileSync("git", ["diff-files", "--name-only"], { cwd: root, encoding: "utf8", env }).trim()
  fs.rmSync(index)
  return dirty === "" ? [] : dirty.split("\n")
}
for (let file = 0; file < 50; file += 1) fs.writeFileSync(path.join(root, `kept-${file}.txt`), String(file))
git(root, "add", "-A")
git(root, "commit", "-q", "-m", "kept")
workingTree(root)
fs.writeFileSync(path.join(root, "kept-7.txt"), "changed")
same("a second tree read hashes only the changed file, not all 52", toHash(), ["kept-7.txt"])
git(root, "commit", "-q", "-am", "kept changed")

const tick = new Date("2026-12-05T00:00:00Z")
const sameSize = path.join(root, "same-size.txt")
git(root, "config", "core.trustctime", "false")
fs.writeFileSync(sameSize, "limit 40")
fs.utimesSync(sameSize, tick, tick)
git(root, "add", "same-size.txt")
fs.utimesSync(path.join(root, ".git", "index"), tick, tick)
fs.writeFileSync(sameSize, "limit 50")
fs.utimesSync(sameSize, tick, tick)
same(
  "an edit of the same size in the tick the index was written still reaches the tree",
  git(root, "cat-file", "-p", `${workingTree(root)}:same-size.txt`),
  "limit 50",
)
git(root, "config", "--unset", "core.trustctime")
git(root, "commit", "-q", "-am", "same size")

fs.writeFileSync(path.join(root, "a.txt"), "two")
fs.writeFileSync(path.join(root, "new.txt"), "new")
fs.writeFileSync(path.join(root, "ignored.txt"), "ignored")
const checked = stampChecked(root, workingTree(root))
git(root, "add", "-A")
git(root, "commit", "-q", "-m", "two")
same("the commit of exactly the checked files counts as checked", isChecked(root, "HEAD"), true)
same("the checked tree is the committed tree", checked, git(root, "rev-parse", "HEAD^{tree}"))

fs.writeFileSync(path.join(root, "a.txt"), "three")
git(root, "commit", "-q", "-am", "three")
same("an edit after the check is not checked", isChecked(root, "HEAD"), false)

installHooks(root)
const hooksPath = configured("core.hooksPath")
const push = () => spawnSync("git", ["push", "-q", "origin", "HEAD:refs/heads/main"], { cwd: root, encoding: "utf8" })
const refused = push()
same("git push refuses the unchecked commit", refused.status === 0, false)
same("the refusal says no gate passed on it", refused.stderr.includes("no gate passed on HEAD at"), true)
same("and names pnpm land, which runs the gate and stamps", refused.stderr.includes("Run pnpm land"), true)
const gateOn = (status) =>
  runGate({
    cheap: [[["format"]]],
    later: async () => [[["unit-tests"]]],
    run: async ([name]) => (name === "unit-tests" ? status : 0),
    stamp: () => stampChecked(root, workingTree(root)),
  })
await gateOn(1)
same("a gate whose test failed stamps nothing, so the push is refused", push().status === 0, false)
await gateOn(0)
const allowed = push()
same(
  `git push takes the commit the gate passed${hooksPath ? ` (through ${hooksPath})` : ""}`,
  [allowed.status, allowed.stderr.trim()],
  [0, ""],
)

const blob = git(root, "hash-object", "-w", "--stdin", { input: "bytes" })
const only = (name) =>
  git(root, "commit-tree", git(root, "mktree", { input: `100644 blob ${blob}\t${name}\n` }), "-m", name)
const proof = only("shot.png")
same(
  "a png-only commit pushed to archive/proof needs a check like any unchecked commit",
  uncheckedPushes(root, `${proof} ${proof} refs/heads/archive/proof ${zero}\n`).length,
  1,
)

const offline = path.join(folder, "offline")
git(folder, "clone", "-q", remote, offline)
const mainBefore = git(offline, "rev-parse", "origin/main")
git(offline, "remote", "set-url", "origin", path.join(folder, "missing.git"))
same("a failed fetch of main falls back to the local origin/main", knowsMain(offline), true)
same("and leaves it where it was", git(offline, "rev-parse", "origin/main"), mainBefore)
git(offline, "config", "protocol.ext.allow", "always")
git(offline, "remote", "set-url", "origin", "ext::sleep 5")
const started = Date.now()
same("a fetch that hangs stops at its timeout and falls back too", knowsMain(offline, 500), true)
same("within the timeout, not the hang", Date.now() - started < 3000, true)

const fetches = path.join(folder, "fetches")
const countingUploadPack = path.join(folder, "counting-upload-pack")
fs.writeFileSync(countingUploadPack, `#!/bin/sh\necho fetch >> "${fetches}"\nexec git-upload-pack "$@"\n`, {
  mode: 0o755,
})
git(offline, "remote", "set-url", "origin", remote)
git(offline, "config", "remote.origin.uploadpack", countingUploadPack)
const fetched = () => (fs.existsSync(fetches) ? fs.readFileSync(fetches, "utf8").trim().split("\n").length : 0)
const gateEnv = { ...process.env }
fetchMainOnce(offline, gateEnv)
for (let step = 0; step < 5; step += 1) knowsMain(offline, undefined, gateEnv)
same("five steps after the gate fetched main fetch it no more", fetched(), 1)
knowsMain(offline)
same("a step run outside the gate still fetches", fetched(), 2)

console.log("checked tests passed")
