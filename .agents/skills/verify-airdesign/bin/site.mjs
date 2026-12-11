import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"

export const appPlaceholder = "http://verify-app.invalid"
export const fakeOrigins = { app: "https://app.example", site: "https://site.example" }
const sourceDirs = ["apps/site", "packages/theme", "packages/catalog/src"]
const skipped = new Set(["node_modules", "dist", ".astro", ".wrangler"])

function walk(dir, found = []) {
  if (!existsSync(dir)) return found
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (skipped.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, found)
    else found.push(full)
  }
  return found
}

export function siteKey(repo) {
  const hash = createHash("sha1")
  for (const dir of sourceDirs)
    for (const file of walk(path.join(repo, dir))) {
      hash.update(path.relative(repo, file))
      hash.update(readFileSync(file))
    }
  return hash.digest("hex").slice(0, 16)
}

export function siteCache(key, root = path.join(os.homedir(), "tmp", "verify-airdesign-cache")) {
  return path.join(root, `site-${key}`)
}

export function astroBuild(repo, outDir) {
  execFileSync("pnpm", ["exec", "astro", "build", "--mode", "test", "--outDir", outDir], {
    cwd: path.join(repo, "apps/site"),
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1 << 28,
    env: { ...process.env, PUBLIC_APP_ORIGIN: appPlaceholder, ASTRO_TELEMETRY_DISABLED: "1" },
  })
}

const waitBuffer = new Int32Array(new SharedArrayBuffer(4))

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code === "EPERM"
  }
}

function withSiteLock(lockDir, work) {
  const pidFile = path.join(lockDir, "pid")
  mkdirSync(path.dirname(lockDir), { recursive: true })
  for (;;) {
    try {
      mkdirSync(lockDir)
      writeFileSync(pidFile, String(process.pid))
      break
    } catch (error) {
      if (error?.code !== "EEXIST") throw error
      try {
        const owner = Number(readFileSync(pidFile, "utf8").trim())
        if (Number.isInteger(owner) && owner > 0 && !pidAlive(owner)) {
          rmSync(lockDir, { recursive: true, force: true })
          continue
        }
      } catch {}
      Atomics.wait(waitBuffer, 0, 0, 100)
    }
  }
  try {
    return work()
  } finally {
    rmSync(lockDir, { recursive: true, force: true })
  }
}

export function builtSite(repo, root, build = astroBuild) {
  const cached = siteCache(siteKey(repo), root)
  if (existsSync(path.join(cached, "index.html"))) return { dist: cached, built: false }
  return withSiteLock(`${cached}.lock`, () => {
    if (existsSync(path.join(cached, "index.html"))) return { dist: cached, built: false }
    const partial = `${cached}.partial-${String(process.pid)}`
    const outDir = path.join(repo, "apps/site/dist", `verify-${String(process.pid)}`)
    rmSync(partial, { recursive: true, force: true })
    rmSync(outDir, { recursive: true, force: true })
    mkdirSync(path.dirname(cached), { recursive: true })
    try {
      build(repo, outDir)
      cpSync(outDir, partial, { recursive: true })
    } finally {
      rmSync(outDir, { recursive: true, force: true })
    }
    rmSync(cached, { recursive: true, force: true })
    renameSync(partial, cached)
    return { dist: cached, built: true }
  })
}

export function siteFile(dist, pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const wanted = path.join(dist, path.normalize(decoded))
  if (wanted !== dist && !wanted.startsWith(`${dist}${path.sep}`)) return null
  if (existsSync(wanted) && statSync(wanted).isFile()) return wanted
  const index = path.join(wanted, "index.html")
  return existsSync(index) ? index : null
}

export function withAppOrigin(text, appOrigin) {
  return text.replaceAll(appPlaceholder, appOrigin)
}

export function moveLocation(location, real) {
  if (location === undefined) return undefined
  if (location.startsWith(fakeOrigins.site)) return `${real.site}${location.slice(fakeOrigins.site.length)}`
  if (location.startsWith(fakeOrigins.app)) return `${real.app}${location.slice(fakeOrigins.app.length)}`
  return location
}
