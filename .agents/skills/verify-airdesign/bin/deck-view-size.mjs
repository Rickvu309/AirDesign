import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createHash } from "node:crypto"
import { gzipSync } from "node:zlib"
import { baseTree, installIn } from "./proof.mjs"

const cacheFile = path.join(os.homedir(), ".cache", "airdesign", "deck-view-size.json")
const entry = "deck-view.html"
export const probeVersion = createHash("sha256")
  .update(readFileSync(fileURLToPath(import.meta.url)))
  .digest("hex")
  .slice(0, 12)

export function deckViewFiles(manifest) {
  const start = manifest[entry]
  if (start === undefined) throw new Error(`the build manifest has no ${entry} entry`)
  const files = new Set()
  const walk = (key) => {
    const chunk = manifest[key]
    if (chunk === undefined || files.has(chunk.file)) return
    files.add(chunk.file)
    for (const sheet of chunk.css ?? []) files.add(sheet)
    for (const next of chunk.imports ?? []) walk(next)
  }
  walk(entry)
  return [...files].sort()
}

export function sizeOf(files, read) {
  let bytes = 0
  let gzip = 0
  for (const file of files) {
    const content = read(file)
    bytes += content.length
    gzip += gzipSync(content, { level: 9 }).length
  }
  return { bytes, gzip, files: files.length }
}

export const growth = (base, head) => (head.bytes - base.bytes) / base.bytes

const run = (cwd, command, args, log) => {
  try {
    execFileSync(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 })
  } catch (error) {
    writeFileSync(log, `${String(error.stdout ?? "")}${String(error.stderr ?? "")}`)
    throw new Error(`${command} ${args.join(" ")} failed in ${cwd}; see ${log}`)
  }
}

export function measure(repo, scratch) {
  const out = path.join(scratch, "web")
  mkdirSync(scratch, { recursive: true })
  run(repo, "pnpm", ["--filter", "web^...", "run", "build"], path.join(scratch, "packages.log"))
  run(
    path.join(repo, "apps/web"),
    "pnpm",
    ["exec", "vite", "build", "--manifest", "--outDir", out, "--emptyOutDir", "--logLevel", "error"],
    path.join(scratch, "vite.log"),
  )
  const manifest = JSON.parse(readFileSync(path.join(out, ".vite/manifest.json"), "utf8"))
  const size = sizeOf(deckViewFiles(manifest), (file) => readFileSync(path.join(out, file)))
  rmSync(out, { recursive: true, force: true })
  return size
}

const readCache = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {})

export function baseSize(repo, commit, scratch, { cache = cacheFile, measureAt = measure, probe = probeVersion } = {}) {
  const key = `${commit} ${probe}`
  const known = readCache(cache)[key]
  if (known !== undefined) return { ...known, cached: true }
  const dir = baseTree(repo, commit, [], path.join(scratch, "trees"))
  try {
    installIn(dir)
    const size = measureAt(dir, path.join(scratch, `base-${commit.slice(0, 12)}`))
    mkdirSync(path.dirname(cache), { recursive: true })
    writeFileSync(cache, `${JSON.stringify({ ...readCache(cache), [key]: size }, null, 2)}\n`)
    return { ...size, cached: false }
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: repo, stdio: "ignore" })
  }
}

export function deckViewSize(repo, base, scratch) {
  const commit = execFileSync("git", ["rev-parse", "--verify", `${base}^{commit}`], {
    cwd: repo,
    encoding: "utf8",
  }).trim()
  const head = measure(repo, path.join(scratch, "head"))
  const before = baseSize(repo, commit, scratch)
  return { base: { commit, ...before }, head, growth: growth(before, head) }
}

const invoked = process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
if (invoked) {
  const args = process.argv.slice(2)
  const at = args.indexOf("--base")
  const repo = path.resolve(fileURLToPath(new URL("../../../../", import.meta.url)))
  const base =
    at === -1
      ? execFileSync("git", ["merge-base", "HEAD", "origin/main"], { cwd: repo, encoding: "utf8" }).trim()
      : args[at + 1]
  const scratch = path.join(os.homedir(), "tmp", "prove", `deck-view-${String(process.pid)}`)
  try {
    process.stdout.write(`${JSON.stringify(deckViewSize(repo, base, scratch))}\n`)
  } catch (error) {
    process.stderr.write(`deck-view-size: ${String(error.message ?? error)}\n`)
    process.exitCode = 2
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}
