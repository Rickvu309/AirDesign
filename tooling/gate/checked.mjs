import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const git = (root, args, env = process.env) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"] }).trim()

const commonDir = (root) => path.resolve(root, git(root, ["rev-parse", "--git-common-dir"]))

const stampFolder = (root) => path.join(commonDir(root), "airdesign-checked")

export const seedIndex = (root, index, env) => {
  const own = path.resolve(root, git(root, ["rev-parse", "--git-path", "index"]))
  if (fs.existsSync(own)) {
    fs.copyFileSync(own, index)
    const { atime, mtime } = fs.statSync(own)
    fs.utimesSync(index, atime, mtime)
  } else git(root, ["read-tree", "HEAD"], env)
}

export const workingTree = (root) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "checked-index-"))
  try {
    const index = path.join(folder, "index")
    const env = { ...process.env, GIT_INDEX_FILE: index }
    seedIndex(root, index, env)
    git(root, ["add", "-A"], env)
    return git(root, ["write-tree"], env)
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
}

export const stampChecked = (root, tree = workingTree(root)) => {
  const folder = stampFolder(root)
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, tree), "")
  return tree
}

export const treeOf = (root, commit) => git(root, ["rev-parse", `${commit}^{tree}`])

export const isChecked = (root, commit) => fs.existsSync(path.join(stampFolder(root), treeOf(root, commit)))

export const fetchMainMilliseconds = 10_000

const mainFetched = "AIRDESIGN_MAIN_FETCHED"

const fetchMain = (root, timeout) =>
  spawnSync("git", ["fetch", "--quiet", "--no-tags", "--no-write-fetch-head", "origin", "main"], {
    cwd: root,
    stdio: "ignore",
    timeout,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  })

export const knowsMain = (root, timeout = fetchMainMilliseconds, env = process.env) => {
  if (env[mainFetched] !== commonDir(root)) fetchMain(root, timeout)
  try {
    git(root, ["rev-parse", "--verify", "--quiet", "refs/remotes/origin/main"])
    return true
  } catch {
    return false
  }
}

export const fetchMainOnce = (root, env = process.env) => {
  const known = knowsMain(root, fetchMainMilliseconds, {})
  env[mainFetched] = commonDir(root)
  return known
}

export const pushedRefs = (pushed) =>
  pushed
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter((words) => words.length >= 2 && /^[0-9a-f]{40}$/.test(words[1]) && !/^0+$/.test(words[1]))
    .map(([ref, commit, to, remote]) => ({
      ref,
      commit,
      to,
      remote: /^0*$/.test(remote ?? "") ? undefined : remote,
    }))

export const uncheckedPushes = (root, pushed) =>
  pushedRefs(pushed)
    .filter(({ commit }) => !isChecked(root, commit))
    .map(({ ref, commit }) => ({ ref, commit }))
