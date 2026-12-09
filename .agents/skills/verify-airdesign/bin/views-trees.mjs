import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout as pause } from "node:timers/promises"
import { installIn } from "./proof.mjs"

export const treesRoot = path.join(os.homedir(), "tmp", "prove", "trees")
export const unusedFor = 2 * 24 * 3600_000

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

export async function holdLock(lock, { pid = process.pid, every = 1000, isAlive = alive } = {}) {
  for (;;) {
    try {
      mkdirSync(lock)
      writeFileSync(path.join(lock, "pid"), String(pid))
      return () => rmSync(lock, { recursive: true, force: true })
    } catch (error) {
      if (error.code !== "EEXIST") throw error
    }
    const said = path.join(lock, "pid")
    const holder = existsSync(said) ? Number(readFileSync(said, "utf8") || 0) : 0
    if (holder > 0 && !isAlive(holder)) rmSync(lock, { recursive: true, force: true })
    else await pause(every)
  }
}

export function pruneTrees(repo, { root = treesRoot, keep, now = Date.now() } = {}) {
  if (!existsSync(root)) return []
  const pruned = []
  for (const name of readdirSync(root)) {
    if (!/^tree-[0-9a-f]+$/.test(name) || name === keep) continue
    const dir = path.join(root, name)
    const used = existsSync(`${dir}.used`) ? statSync(`${dir}.used`).mtimeMs : statSync(dir).mtimeMs
    if (now - used < unusedFor || existsSync(`${dir}.lock`)) continue
    try {
      execFileSync("git", ["-C", repo, "worktree", "remove", "--force", dir], { stdio: "ignore" })
    } catch {
      continue
    }
    for (const mark of [".built", ".used"]) rmSync(`${dir}${mark}`, { force: true })
    pruned.push(name)
  }
  return pruned
}

export async function sharedTree(repo, commit, { root = treesRoot, install = installIn, lock = holdLock } = {}) {
  mkdirSync(root, { recursive: true })
  const name = `tree-${commit.slice(0, 12)}`
  const dir = path.join(root, name)
  const release = await lock(`${dir}.lock`)
  try {
    if (!existsSync(dir))
      execFileSync("git", ["-C", repo, "worktree", "add", "--detach", "--quiet", dir, commit], { stdio: "ignore" })
    install(dir)
    writeFileSync(`${dir}.used`, commit)
  } catch (error) {
    release()
    throw error
  }
  pruneTrees(repo, { root, keep: name })
  return { dir, release }
}

export async function cachedTree(repo, commit, { launch, cleanup, ...options }) {
  const { dir, release } = await sharedTree(repo, commit, options)
  const built = `${dir}.built`
  const build = !existsSync(built)
  if (!build) release()
  try {
    const run = await launch(dir, build, cleanup)
    if (build) writeFileSync(built, commit)
    return run
  } finally {
    if (build) release()
  }
}
