import fs from "node:fs"
import path from "node:path"
import { packOf } from "ts-packwerk"
import { detachedRun } from "../../scripts/detach.mjs"
import { changedOnBranch, conflictsWithMain, currentBranch, dirtyFiles, succeeds } from "../../scripts/land-git.mjs"
import { checkSlots, machineLockFolder } from "../../scripts/machine-lock.mjs"

const watched = /(?:^|\/)scripts\/(check|gate|land)\.mjs$/
const lanes = { queue: "check", "small-queue": "small job" }

const unitOf = (packs, file) => {
  const pack = packOf(packs, file)?.name
  if (pack !== undefined) return pack
  const parts = file.split("/")
  return ["apps", "packages", "tooling"].includes(parts[0]) && parts.length > 2 ? parts.slice(0, 2).join("/") : parts[0]
}

export const byPack = (files, packDirs) => {
  const packs = packDirs.map((name) => ({ name }))
  const groups = new Map()
  for (const file of files) {
    const unit = unitOf(packs, file)
    groups.set(unit, [...(groups.get(unit) ?? []), file])
  }
  return [...groups].map(([pack, list]) => ({ pack, files: list })).sort((a, b) => a.pack.localeCompare(b.pack))
}

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

const readText = (file) => {
  try {
    return fs.readFileSync(file, "utf8")
  } catch {
    return undefined
  }
}

const inside = (root, folder) => folder === root || folder.startsWith(`${root}/`)

export const queuedJobs = ({ root, folder = machineLockFolder, slots = checkSlots() }) =>
  Object.entries(lanes).flatMap(([queue, lane]) => {
    const where = path.join(folder, queue)
    const names = (fs.existsSync(where) ? fs.readdirSync(where) : [])
      .filter((name) => /^\d+-\d+$/.test(name) && alive(Number(name.split("-")[1])))
      .sort()
    const width = queue === "queue" ? slots : 1
    return names.flatMap((name, ahead) => {
      const [job, ...rest] = (readText(path.join(where, name)) ?? "").trim().split(" ")
      if (!inside(root, rest.join(" "))) return []
      return [
        { kind: job, state: "waiting", pid: Number(name.split("-")[1]), lane, place: Math.max(1, ahead - width + 2) },
      ]
    })
  })

export const runningJobs = ({ root, proc = "/proc", self = process.pid }) => {
  const found = new Map()
  for (const pid of fs.readdirSync(proc).filter((name) => /^\d+$/.test(name))) {
    if (Number(pid) === self) continue
    const words = (readText(path.join(proc, pid, "cmdline")) ?? "").split("\0")
    const at = words.findIndex((word) => watched.test(word))
    if (at === -1) continue
    let cwd
    try {
      cwd = fs.readlinkSync(path.join(proc, pid, "cwd"))
    } catch {
      continue
    }
    if (!inside(root, cwd)) continue
    const kind = watched.exec(words[at])[1]
    const started = fs.statSync(path.join(proc, pid)).mtimeMs
    const held = found.get(kind)
    if (held === undefined || started < held.started)
      found.set(kind, { kind, state: "running", pid: Number(pid), args: words.slice(at + 1).filter(Boolean), started })
  }
  return [...found.values()]
}

const lastLine = (file) =>
  (readText(file) ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .at(-1)

export const detachedJob = ({ root, folder }) => {
  const run = detachedRun({ root, ...(folder === undefined ? {} : { folder }) })
  if (run === undefined) return undefined
  const state = run.code !== undefined ? "ended" : run.alive ? "running" : "died"
  return {
    kind: "detach",
    state,
    command: run.command.join(" "),
    started: run.started,
    ...(run.code === undefined ? {} : { code: run.code, ended: run.ended }),
    log: run.log,
    last: lastLine(run.log),
  }
}

const fetchedAt = (git, root) => {
  const common = git(["rev-parse", "--git-common-dir"])
  if (common.status !== 0) return undefined
  const stat = fs.statSync(path.resolve(root, common.stdout.trim(), "FETCH_HEAD"), { throwIfNoEntry: false })
  return stat?.mtime.toISOString()
}

export const localState = ({ git, root, machine, detachFolder, proc }) => {
  const named = currentBranch(git)
  const branch = named === "HEAD" ? null : named
  const head = succeeds(git(["rev-parse", "HEAD"]), "could not read HEAD").trim()
  const committed = new Date(succeeds(git(["log", "-1", "--format=%cI"]), "could not read HEAD").trim()).toISOString()
  const counted = git(["rev-list", "--left-right", "--count", "origin/main...HEAD"])
  const [behind, ahead] = counted.status === 0 ? counted.stdout.trim().split(/\s+/).map(Number) : [undefined, undefined]
  const packDirs = succeeds(git(["ls-files", "*pack.yml"]), "could not list packs")
    .split("\n")
    .filter(Boolean)
    .map((file) => path.posix.dirname(file))
  const queued = queuedJobs({ root, ...(machine === undefined ? {} : { folder: machine }) })
  const detached = detachedJob({ root, folder: detachFolder })
  const waitingPids = new Set(queued.map((job) => job.pid))
  return {
    root,
    branch,
    head,
    committed,
    ahead,
    behind,
    fetched: fetchedAt(git, root),
    conflicts: counted.status === 0 ? conflictsWithMain(git) : [],
    changed: byPack(changedOnBranch(git), packDirs),
    dirty: dirtyFiles(git),
    jobs: [
      ...runningJobs({ root, ...(proc === undefined ? {} : { proc }) }).filter((job) => !waitingPids.has(job.pid)),
      ...queued,
    ],
    detached,
  }
}

export const failedJob = (local) => {
  const job = local?.detached
  if (job === undefined || Date.parse(job.started) < Date.parse(local.committed)) return undefined
  return job.state === "died" || (job.state === "ended" && job.code !== 0) ? job : undefined
}

export const busy = (local) => local !== undefined && (local.jobs.length > 0 || local.detached?.state === "running")
