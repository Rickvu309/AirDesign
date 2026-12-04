import { spawn } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { expect, it, vi } from "vitest"
import { alive } from "./leftover-runs.mjs"
import { rollbackLaunch } from "./launch-rollback.mjs"

it("ends a half-started launch: waits for the serve process, tears the run down, removes its scratch folder, keeping the log", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "rollback-"))
  const scratch = path.join(root, "scratch")
  mkdirSync(scratch)
  writeFileSync(path.join(scratch, "stack.log"), "boom")
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" })
  const evidenceLog = path.join(root, "stack.log")
  let stopped = 0
  await rollbackLaunch(child, () => (stopped += 1), scratch, evidenceLog)
  expect(alive(child.pid)).toBe(false)
  expect(stopped).toBe(1)
  expect(existsSync(scratch)).toBe(false)
  expect(readFileSync(evidenceLog, "utf8")).toBe("boom")
  rmSync(root, { recursive: true, force: true })
})

it("kills a serve process that ignores SIGTERM once 15 s of patience run out, then tears the run down", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "rollback-"))
  const scratch = path.join(root, "scratch")
  mkdirSync(scratch)
  const child = spawn(
    process.execPath,
    ["-e", 'process.on("SIGTERM", () => {}); console.log("ready"); setInterval(() => {}, 1000)'],
    {
      stdio: ["ignore", "pipe", "ignore"],
    },
  )
  await new Promise((resolve) => child.stdout.once("data", resolve))
  const kill = vi.spyOn(child, "kill")
  const sent = () => kill.mock.calls.map(([signal]) => signal)
  vi.useFakeTimers()
  try {
    let stopped = 0
    const rolled = rollbackLaunch(child, () => (stopped += 1), scratch, path.join(root, "stack.log"))
    await vi.advanceTimersByTimeAsync(14_999)
    expect(sent()).toEqual(["SIGTERM"])
    expect(stopped).toBe(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(sent()).toEqual(["SIGTERM", "SIGKILL"])
    vi.useRealTimers()
    await rolled
    expect(alive(child.pid)).toBe(false)
    expect(child.signalCode).toBe("SIGKILL")
    expect(stopped).toBe(1)
    expect(existsSync(scratch)).toBe(false)
  } finally {
    vi.useRealTimers()
    kill.mockRestore()
    child.kill("SIGKILL")
    rmSync(root, { recursive: true, force: true })
  }
})
