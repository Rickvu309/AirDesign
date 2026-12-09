import { spawn, type ChildProcess } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { afterEach, describe, expect, it } from "vitest"
import { runCli } from "./cli.ts"
import { holderOf, startOf, stopTrial } from "./stop.ts"

const holder = `
const { readFileSync, writeFileSync } = require("node:fs")
const stat = readFileSync("/proc/self/stat", "utf8")
const start = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]
const mode = process.argv[2]
if (mode !== "none") writeFileSync(process.argv[1] + "/lock", mode === "bare" ? process.pid + "\\n" : process.pid + " " + start + "\\n")
else writeFileSync(process.argv[1] + "/ready", "")
process.on("SIGINT", () => process.exit(130))
setInterval(() => {}, 1000)
`

const started: ChildProcess[] = []
const folders: string[] = []

const folder = () => {
  const made = mkdtempSync(path.join(tmpdir(), "trial-stop-"))
  folders.push(made)
  return made
}

const until = async (done: () => boolean) => {
  while (!done()) await sleep(20)
}

const ended = (child: ChildProcess) =>
  new Promise<number | null>((done) =>
    child.exitCode !== null ? done(child.exitCode) : child.once("exit", (code) => done(code)),
  )

async function holding(dir: string, mode: "lock" | "bare" | "none" = "lock"): Promise<ChildProcess> {
  const child = spawn(process.execPath, ["-e", holder, dir, mode], { stdio: "ignore" })
  started.push(child)
  await until(() => existsSync(path.join(dir, mode === "none" ? "ready" : "lock")))
  return child
}

const world = { startOf, signal: (pid: number) => process.kill(pid, "SIGINT"), settle: () => sleep(20), tries: 500 }

afterEach(() => {
  for (const child of started.splice(0)) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL")
  for (const made of folders.splice(0)) rmSync(made, { recursive: true, force: true })
})

describe("trial stop", () => {
  it("interrupts the one process the trial's lock names and waits for it to end", async () => {
    const dir = folder()
    const trial = await holding(dir)
    const bystander = await holding(folder(), "none")
    const stopped = await stopTrial(dir, world)
    expect(stopped.code).toBe(0)
    expect(await ended(trial)).toBe(130)
    expect(bystander.exitCode).toBeNull()
    expect(startOf(bystander.pid!)).toBeDefined()
  })

  it("signals nothing when the pid in the lock now belongs to another process", async () => {
    const dir = folder()
    const other = await holding(folder(), "none")
    writeFileSync(path.join(dir, "lock"), `${String(other.pid)} 1\n`)
    const sent: number[] = []
    const stopped = await stopTrial(dir, { ...world, signal: (pid) => sent.push(pid) })
    expect(stopped).toEqual({
      code: 0,
      message: `the trial that took ${dir} (pid ${String(other.pid)}) has already ended; nothing was signalled`,
    })
    expect(sent).toEqual([])
    expect(other.exitCode).toBeNull()
  })

  it("refuses a lock with no start time, since its pid cannot be told from a reused one", async () => {
    const dir = folder()
    const old = await holding(dir, "bare")
    const sent: number[] = []
    const stopped = await stopTrial(dir, { ...world, signal: (pid) => sent.push(pid) })
    expect(stopped.code).toBe(1)
    expect(stopped.message).toContain("recorded no start time")
    expect(sent).toEqual([])
    expect(old.exitCode).toBeNull()
  })

  it("says so when the folder holds no running trial", async () => {
    const dir = folder()
    expect(await stopTrial(dir, world)).toEqual({ code: 1, message: `no trial is running in ${dir}: it holds no lock` })
  })

  it("stops a trial from the command line by its folder", async () => {
    const dir = folder()
    const trial = await holding(dir)
    const out: string[] = []
    const err: string[] = []
    const code = await runCli(["stop", dir], { out: (line) => out.push(line), err: (line) => err.push(line) })
    expect(code).toBe(0)
    expect(out.join("\n")).toContain("stopped the trial in")
    expect(await ended(trial)).toBe(130)
  })

  it("writes its own pid and start time into the lock it takes", () => {
    const line = `${String(process.pid)} ${startOf(process.pid)!}`
    expect(holderOf(`${line}\n`)).toEqual({ pid: process.pid, start: startOf(process.pid) })
    expect(holderOf(`${String(process.pid)}\n`)).toEqual({ pid: process.pid, start: undefined })
    expect(readFileSync("/proc/self/stat", "utf8")).toContain(String(process.pid))
  })
})
