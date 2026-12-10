import { fileURLToPath } from "node:url"

export type Crash = {
  readonly type: string
  readonly stack: string
  readonly handled: boolean
  readonly email?: string
} & ({ readonly source: "api" } | { readonly source: "web"; readonly origin: string })

type Platform = "node:javascript" | "web:javascript"

type Frame = {
  readonly platform: Platform
  readonly filename: string
  readonly function: string
  readonly in_app: boolean
  readonly lineno: number
  readonly colno: number
}

type Place = { readonly filename: string; readonly in_app: boolean }
type Line = { readonly name: string; readonly file: string; readonly lineno: number; readonly colno: number }

const frameLimit = 30
const lineLimit = 1024
const unknownFunction = "?"
const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url))
const v8Named = /^\s*at (.+?) \((.+):(\d{1,9}):(\d{1,9})\)\s*$/
const v8Bare = /^\s*at (\S+):(\d{1,9}):(\d{1,9})\s*$/
const gecko = /^\s*((?:[^@\s][^@]*)?)@(.+):(\d{1,9}):(\d{1,9})\s*$/
const safeType = /^[A-Za-z_$][\w$]{0,63}$/
const safeFunction = /^[\w$.<> ]{1,120}$/
const safePath = /^[\w@.+-]+(?:\/[\w@.+-]+)*$/
const nodeBuiltin = /^node:[\w.-]+(?:\/[\w.-]+)*$/
const assetName = /^[\w.-]{1,200}\.js$/
const appPath = /^(?:apps|packages)\//
const vendored = "/node_modules/"

function readLine(line: string): Line | undefined {
  if (line.length > lineLimit) return undefined
  const bare = v8Bare.exec(line)
  if (bare) return { name: "", file: bare[1] ?? "", lineno: Number(bare[2]), colno: Number(bare[3]) }
  const named = v8Named.exec(line) ?? gecko.exec(line)
  if (named) return { name: named[1] ?? "", file: named[2] ?? "", lineno: Number(named[3]), colno: Number(named[4]) }
  return undefined
}

function functionName(name: string): string {
  return name !== "<anonymous>" && safeFunction.test(name) ? name : unknownFunction
}

function localPath(file: string): string | undefined {
  if (!file.startsWith("file://")) return file
  try {
    return fileURLToPath(file)
  } catch {
    return undefined
  }
}

function apiPlace(file: string): Place | undefined {
  if (nodeBuiltin.test(file)) return { filename: file, in_app: false }
  const path = localPath(file)
  if (path === undefined) return undefined
  const library = path.lastIndexOf(vendored)
  if (library >= 0) {
    const filename = path.slice(library + vendored.length)
    return safePath.test(filename) ? { filename, in_app: false } : undefined
  }
  if (!path.startsWith(repoRoot)) return undefined
  const filename = path.slice(repoRoot.length)
  return appPath.test(filename) && safePath.test(filename) ? { filename, in_app: true } : undefined
}

function webPlace(file: string, origin: string): Place | undefined {
  const assets = `${origin}/assets/`
  if (!file.startsWith(assets) || !assetName.test(file.slice(assets.length))) return undefined
  return { filename: file, in_app: true }
}

function frames(crash: Crash): Frame[] {
  const platform: Platform = crash.source === "api" ? "node:javascript" : "web:javascript"
  const kept: Frame[] = []
  for (const line of crash.stack.split("\n")) {
    if (kept.length === frameLimit) break
    const read = readLine(line)
    if (read === undefined) continue
    const place = crash.source === "api" ? apiPlace(read.file) : webPlace(read.file, crash.origin)
    if (place === undefined) continue
    kept.push({
      platform,
      filename: place.filename,
      function: functionName(read.name),
      in_app: place.in_app,
      lineno: read.lineno,
      colno: read.colno,
    })
  }
  return kept.reverse()
}

function wellFormed(crash: Crash): boolean {
  if (typeof crash !== "object" || crash === null) return false
  const placed = crash.source === "api" || (crash.source === "web" && typeof crash.origin === "string")
  return (
    placed &&
    typeof crash.type === "string" &&
    typeof crash.stack === "string" &&
    typeof crash.handled === "boolean" &&
    (crash.email === undefined || typeof crash.email === "string")
  )
}

export function crashProperties(crash: Crash) {
  if (!wellFormed(crash)) return undefined
  const stack = frames(crash)
  if (!stack.some((frame) => frame.in_app)) return undefined
  const type = safeType.test(crash.type) ? crash.type : "Error"
  return {
    $exception_list: [
      {
        type,
        value: type,
        mechanism: { handled: crash.handled, synthetic: false },
        stacktrace: { type: "raw", frames: stack },
      },
    ],
    $exception_level: "error",
    source: crash.source,
  }
}
