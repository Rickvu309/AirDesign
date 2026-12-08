import { spawn, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { closeSync, existsSync, openSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

export type Ran = {
  readonly code: number | null
  readonly timedOut: boolean
  readonly stdout: string
  readonly stderr: string
  readonly left: number
}

export type Spawn = {
  readonly file: string
  readonly args: readonly string[]
  readonly cwd: string
  readonly env: Readonly<Record<string, string>>
  readonly timeoutMs: number
  readonly mark: string
  readonly stdoutTo?: string
  readonly keep?: boolean
}

export const markName = "TRIAL_RUN_MARK"

const keepChars = 16_000

const closeGraceMs = 1_000

const termGraceMs = 2_000

const goneWithinMs = 3_000

const live = new Map<number, string>()

const scoped = new Map<string, string>()

const atExit = new Set<() => void>()

let closed = false

export const stopping = (): boolean => closed

export const newMark = (): string => randomBytes(8).toString("hex")

export const onExit = (step: () => void): (() => void) => {
  atExit.add(step)
  return () => atExit.delete(step)
}

const procs = existsSync("/proc/self/stat")

let scopeBase: string | null | undefined

export const useScopes = (on: boolean): void => {
  scopeBase = on ? undefined : null
}

const scopeArgs = (unit: string) => ["--user", "--scope", "--quiet", "--collect", `--unit=${unit}`, "--"]

const busNames = ["XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"]

export const scopes = (): string | null => {
  if (scopeBase !== undefined) return scopeBase
  scopeBase = null
  if (!procs) return null
  const unit = `trial-${process.pid}-probe-${newMark()}`
  try {
    const ran = spawnSync("systemd-run", [...scopeArgs(unit), "cat", "/proc/self/cgroup"], {
      encoding: "utf8",
      timeout: 5_000,
      stdio: ["ignore", "pipe", "ignore"],
    })
    const line = ran.status === 0 ? ran.stdout.split("\n").find((each) => each.startsWith("0::")) : undefined
    const at = line === undefined ? undefined : path.join("/sys/fs/cgroup", line.slice(3).trim())
    if (
      at !== undefined &&
      path.basename(at) === `${unit}.scope` &&
      existsSync(path.join(path.dirname(at), "cgroup.procs"))
    )
      scopeBase = path.dirname(at)
  } catch {}
  return scopeBase
}

const members = (dir: string): number[] => {
  try {
    return readFileSync(path.join(dir, "cgroup.procs"), "utf8")
      .split("\n")
      .filter((line) => line !== "")
      .map(Number)
  } catch {
    return []
  }
}

const killScope = (dir: string) => {
  try {
    writeFileSync(path.join(dir, "cgroup.kill"), "1")
  } catch {
    for (const pid of members(dir))
      try {
        process.kill(pid, "SIGKILL")
      } catch {}
  }
}

export const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM"
  }
}

export const stopLeftScopes = (): number => {
  const base = scopes()
  if (base === null) return 0
  let stopped = 0
  for (const name of readdirSync(base)) {
    const owner = /^trial-(\d+)-.*\.scope$/.exec(name)?.[1]
    if (owner === undefined || alive(Number(owner)) || members(path.join(base, name)).length === 0) continue
    killScope(path.join(base, name))
    stopped++
  }
  return stopped
}

let units = 0

type Proc = { readonly pid: number; readonly pgid: number; readonly mark?: string }

const table = (): Proc[] =>
  readdirSync("/proc").flatMap((name) => {
    const pid = Number(name)
    if (!Number.isInteger(pid) || pid === process.pid) return []
    try {
      const fields = readFileSync(`/proc/${pid}/stat`, "utf8")
        .replace(/^.*\) /s, "")
        .split(" ")
      if (fields[0] === "Z" || fields[0] === "X") return []
      const entry = readFileSync(`/proc/${pid}/environ`, "latin1")
        .split("\0")
        .find((each) => each.startsWith(`${markName}=`))
      return [
        { pid, pgid: Number(fields[2]), ...(entry === undefined ? {} : { mark: entry.slice(markName.length + 1) }) },
      ]
    } catch {
      return []
    }
  })

type Targets = { readonly groups: number[]; readonly pids: number[]; readonly scopes: string[]; readonly count: number }

const scopesMarked = (prefix: string) => [...scoped].filter(([, mark]) => mark.startsWith(prefix)).map(([dir]) => dir)

const targets = (groups: readonly number[], prefix: string, held?: readonly number[]): Targets => {
  if (!procs) {
    const living = groups.filter((pgid) => {
      try {
        process.kill(-pgid, 0)
        return true
      } catch {
        return false
      }
    })
    return { groups: living, pids: [], scopes: [], count: living.length }
  }
  const all = table()
  const ours = all.filter((each) => each.mark?.startsWith(prefix) === true)
  const mine = held ?? groups.filter((pgid) => ours.some((each) => each.pgid === pgid))
  const inGroups = all.filter((each) => mine.includes(each.pgid))
  const dirs = scopesMarked(prefix)
  const inScopes = dirs.flatMap(members).filter((pid) => pid !== process.pid)
  return {
    groups: [...mine],
    pids: [...new Set([...ours.map((each) => each.pid), ...inScopes])],
    scopes: dirs,
    count: new Set([...ours.map((each) => each.pid), ...inGroups.map((each) => each.pid), ...inScopes]).size,
  }
}

const send = ({ groups, pids, scopes: dirs }: Targets, name: NodeJS.Signals) => {
  if (name === "SIGKILL") for (const dir of dirs) killScope(dir)
  for (const pgid of groups)
    try {
      process.kill(-pgid, name)
    } catch {}
  for (const pid of pids)
    try {
      process.kill(pid, name)
    } catch {}
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

const waitGone = async (held: readonly number[], prefix: string, ms: number): Promise<number> => {
  const until = Date.now() + ms
  for (;;) {
    const left = targets(held, prefix, held).count
    if (left === 0 || Date.now() >= until) return left
    await pause(50)
  }
}

const groupsMarked = (prefix: string) => [...live].filter(([, mark]) => mark.startsWith(prefix)).map(([pgid]) => pgid)

export const stopMarked = async (prefix: string): Promise<number> => {
  const groups = groupsMarked(prefix)
  const found = targets(groups, prefix)
  let left = found.count
  if (left > 0) {
    send(found, "SIGTERM")
    left = await waitGone(found.groups, prefix, termGraceMs)
    if (left > 0) {
      send(targets(found.groups, prefix, found.groups), "SIGKILL")
      left = await waitGone(found.groups, prefix, goneWithinMs)
    }
  }
  if (left === 0) {
    for (const pgid of groups) live.delete(pgid)
    for (const dir of scopesMarked(prefix)) scoped.delete(dir)
  }
  return left
}

export const stopAll = async (): Promise<number> => {
  closed = true
  const marks = [...new Set([...live.values(), ...scoped.values()])]
  const left = await Promise.all(marks.map((mark) => stopMarked(mark)))
  return left.reduce((sum, each) => sum + each, 0)
}

const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

export const stopAllSync = (): number => {
  closed = true
  const marks = [...new Set([...live.values(), ...scoped.values()])]
  for (const mark of marks) send(targets(groupsMarked(mark), mark), "SIGKILL")
  const until = Date.now() + goneWithinMs
  let left = 0
  do {
    left = marks.reduce((sum, mark) => sum + targets(groupsMarked(mark), mark).count, 0)
    if (left > 0) sleepSync(50)
  } while (left > 0 && Date.now() < until)
  return left
}

export const runExitSteps = () => {
  for (const step of [...atExit]) {
    atExit.delete(step)
    try {
      step()
    } catch {}
  }
}

export const installStops = (say: (line: string) => void): void => {
  let stopping = false
  const on = (name: NodeJS.Signals, code: number) =>
    process.on(name, () => {
      if (stopping) return
      stopping = true
      say(`trial: ${name}, stopping every process this trial started`)
      void stopAll().then((left) => {
        say(
          left > 0
            ? `trial: ${left} process(es) would not stop`
            : scopeBase
              ? "trial: stopped, nothing is left in the runs' control groups"
              : "trial: stopped, none of the run's process group is left",
        )
        runExitSteps()
        process.exit(code)
      })
    })
  on("SIGINT", 130)
  on("SIGTERM", 143)
  on("SIGHUP", 129)
  process.on("exit", () => {
    if (live.size > 0 || scoped.size > 0) stopAllSync()
    runExitSteps()
  })
}

export const exec = (spec: Spawn): Promise<Ran> =>
  new Promise((done) => {
    if (closed) {
      done({ code: null, timedOut: false, stdout: "", stderr: "trial is stopping", left: 0 })
      return
    }
    const fd = spec.stdoutTo === undefined ? undefined : openSync(spec.stdoutTo, "w")
    const base = scopes()
    const unit = `trial-${process.pid}-${(units += 1)}`
    const env: Record<string, string> = { ...spec.env, [markName]: spec.mark }
    const bus = busNames.filter((name) => process.env[name] !== undefined && env[name] === undefined)
    const unset = [...bus, ...(env["INVOCATION_ID"] === undefined ? ["INVOCATION_ID"] : [])].flatMap((name) => [
      "-u",
      name,
    ])
    const child =
      base === null
        ? spawn(spec.file, [...spec.args], {
            cwd: spec.cwd,
            env,
            detached: true,
            stdio: ["ignore", fd ?? "pipe", "pipe"],
          })
        : spawn("systemd-run", [...scopeArgs(unit), "env", ...unset, "--", spec.file, ...spec.args], {
            cwd: spec.cwd,
            env: { ...env, ...Object.fromEntries(bus.map((name) => [name, process.env[name]!])) },
            detached: true,
            stdio: ["ignore", fd ?? "pipe", "pipe"],
          })
    if (child.pid !== undefined) live.set(child.pid, spec.mark)
    if (base !== null) scoped.set(path.join(base, `${unit}.scope`), spec.mark)
    const shut = new Promise<void>((closedNow) => child.on("close", () => closedNow()))
    let stdout = ""
    let stderr = ""
    let timedOut = false
    child.stdout?.on("data", (chunk: Buffer) => (stdout = (stdout + chunk.toString()).slice(-keepChars)))
    child.stderr?.on("data", (chunk: Buffer) => (stderr = (stderr + chunk.toString()).slice(-keepChars)))
    const timer = setTimeout(() => {
      timedOut = true
      void stopMarked(spec.mark)
    }, spec.timeoutMs)
    let settled = false
    const finish = (code: number | null, left: number) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (fd !== undefined) closeSync(fd)
      child.stdout?.destroy()
      child.stderr?.destroy()
      done({ code, timedOut, stdout, stderr, left })
    }
    child.on("error", (error) => {
      stderr += String(error.message)
      finish(127, 0)
    })
    child.on("exit", (code) => {
      void (spec.keep === true ? Promise.resolve(0) : stopMarked(spec.mark)).then(async (left) => {
        await Promise.race([shut, pause(closeGraceMs)])
        finish(timedOut ? null : code, left)
      })
    })
  })

export const shell = (
  command: string,
  cwd: string,
  env: Readonly<Record<string, string>>,
  timeoutMs: number,
  mark: string,
  keep = false,
): Promise<Ran> => exec({ file: "sh", args: ["-c", command], cwd, env, timeoutMs, mark, keep })
