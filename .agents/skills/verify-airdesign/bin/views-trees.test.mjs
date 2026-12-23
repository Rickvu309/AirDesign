import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { cachedTree, holdLock, pruneTrees, unusedFor } from "./views-trees.mjs"
import { fixtureGit } from "../../../../tooling/shared/fixture-git.mjs"

const gitRepo = () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "views-trees-"))
  const git = (...args) =>
    execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], {
      encoding: "utf8",
      env: fixtureGit(),
    }).trim()
  git("init", "-q")
  git("commit", "-q", "--allow-empty", "-m", "one")
  return { repo, commit: git("rev-parse", "HEAD") }
}

describe("the lock on a shared tree", () => {
  it("takes over a lock whose holder is gone", async () => {
    const lock = path.join(mkdtempSync(path.join(os.tmpdir(), "views-lock-")), "tree.lock")
    mkdirSync(lock)
    writeFileSync(path.join(lock, "pid"), "999999")
    const release = await holdLock(lock, { isAlive: () => false, every: 1 })
    expect(existsSync(path.join(lock, "pid"))).toBe(true)
    release()
    expect(existsSync(lock)).toBe(false)
  })

  it("waits while a live holder keeps it", async () => {
    const lock = path.join(mkdtempSync(path.join(os.tmpdir(), "views-lock-")), "tree.lock")
    const first = await holdLock(lock)
    let second = false
    const waiting = holdLock(lock, { every: 5 }).then((release) => {
      second = true
      return release
    })
    await new Promise((resolve) => setImmediate(resolve))
    expect(second).toBe(false)
    first()
    ;(await waiting)()
    expect(second).toBe(true)
  })
})

describe("cached base trees", () => {
  const options = (root, launches) => ({
    root,
    install: () => {},
    cleanup: {},
    launch: async (dir, build) => {
      launches.push(build)
      return `run-${String(launches.length)}`
    },
  })

  it("builds a commit's tree once, then launches it without a build", async () => {
    const { repo, commit } = gitRepo()
    const root = mkdtempSync(path.join(os.tmpdir(), "views-root-"))
    const launches = []
    expect(await cachedTree(repo, commit, options(root, launches))).toBe("run-1")
    expect(await cachedTree(repo, commit, options(root, launches))).toBe("run-2")
    expect(launches).toEqual([true, false])
    expect(existsSync(path.join(root, `tree-${commit.slice(0, 12)}.lock`))).toBe(false)
  })

  it("does not mark a tree built when its launch fails, so the next run builds it", async () => {
    const { repo, commit } = gitRepo()
    const root = mkdtempSync(path.join(os.tmpdir(), "views-root-"))
    const failing = {
      root,
      install: () => {},
      cleanup: {},
      launch: async () => Promise.reject(new Error("build failed")),
    }
    await expect(cachedTree(repo, commit, failing)).rejects.toThrow("build failed")
    expect(existsSync(path.join(root, `tree-${commit.slice(0, 12)}.built`))).toBe(false)
    expect(existsSync(path.join(root, `tree-${commit.slice(0, 12)}.lock`))).toBe(false)
  })

  it("prunes a tree unused for two days, and keeps a fresh one and a locked one", async () => {
    const { repo, commit } = gitRepo()
    const root = mkdtempSync(path.join(os.tmpdir(), "views-root-"))
    for (const name of ["tree-aaaaaaaaaaaa", "tree-bbbbbbbbbbbb", "tree-cccccccccccc"]) {
      execFileSync("git", ["-C", repo, "worktree", "add", "--detach", "--quiet", path.join(root, name), commit])
      writeFileSync(path.join(root, `${name}.used`), commit)
    }
    const old = new Date(Date.now() - unusedFor - 60_000)
    for (const name of ["tree-aaaaaaaaaaaa", "tree-cccccccccccc"]) utimesSync(path.join(root, `${name}.used`), old, old)
    mkdirSync(path.join(root, "tree-cccccccccccc.lock"))
    expect(pruneTrees(repo, { root })).toEqual(["tree-aaaaaaaaaaaa"])
    expect(existsSync(path.join(root, "tree-aaaaaaaaaaaa"))).toBe(false)
    expect(existsSync(path.join(root, "tree-bbbbbbbbbbbb"))).toBe(true)
    expect(existsSync(path.join(root, "tree-cccccccccccc"))).toBe(true)
  })
})
