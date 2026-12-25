import { spawn } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, expect, it } from "vitest"
import { alive } from "./leftover-runs.mjs"
import { fakeStack } from "./fake-stack.mjs"
import { siteCache, siteKey } from "./site.mjs"

const homes = []
afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true })
})

const views = new URL("./prove-views.mjs", import.meta.url).href
const proof = new URL("./proof.mjs", import.meta.url).href

const capture = `
const { captureSides } = await import(${JSON.stringify(views)})
const { launchAt } = await import(${JSON.stringify(proof)})
const drawn = await captureSides({
  repo: process.env.FAKE_REPO,
  sides: [{ key: "after", name: "head fake" }],
  spec: { script: "", styles: ["neutral"], limitSeconds: 1 },
  out: process.env.FAKE_OUT,
  launch: (dir, _build, cleanup) => launchAt(dir, false, cleanup),
  say: () => {},
})
process.stdout.write(JSON.stringify(drawn))
`

function finished(child) {
  return new Promise((resolve) => {
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (chunk) => (stdout += chunk))
    child.stderr.on("data", (chunk) => (stderr += chunk))
    child.on("close", (status) => resolve({ status, stdout, stderr }))
  })
}

it("fails the side, with the reason, when its stack does not start, and leaves nothing running", async () => {
  const home = mkdtempSync(path.join(os.tmpdir(), "views-stack-"))
  homes.push(home)
  copyFileSync("/bin/sh", path.join(home, "postgres"))
  const repo = fakeStack(path.join(home, "work"))
  const cached = siteCache(siteKey(repo), path.join(home, "tmp", "verify-airdesign-cache"))
  mkdirSync(cached, { recursive: true })
  writeFileSync(path.join(cached, "index.html"), "<title>site</title>")
  const out = path.join(home, "out")
  mkdirSync(out)
  const done = await finished(
    spawn(process.execPath, ["--input-type=module", "-e", capture], {
      cwd: repo,
      env: { ...process.env, HOME: home, FAKE_STACK: "bootstrap-fails", FAKE_REPO: repo, FAKE_OUT: out },
      stdio: ["ignore", "pipe", "pipe"],
    }),
  )
  expect(done.stderr).toBe("")
  const [side] = JSON.parse(done.stdout)
  expect(side.error).toMatch(/^head fake stack did not start: launch at .+ failed/)
  expect(side.manifest).toBeUndefined()
  const pids = existsSync(path.join(home, "fake-postgres.pids"))
    ? [...readFileSync(path.join(home, "fake-postgres.pids"), "utf8").matchAll(/^\d+$/gm)].map(Number)
    : []
  expect(pids.every((pid) => !alive(pid))).toBe(true)
  const scratch = path.join(home, "tmp", "verify-airdesign-scratch")
  const runs = existsSync(scratch) ? readdirSync(scratch).filter((name) => /Z-[0-9a-f]{6}$/.test(name)) : []
  expect(runs).toEqual([])
}, 60_000)
