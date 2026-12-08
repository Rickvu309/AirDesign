import { rmSync } from "node:fs"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"

const runText =
  /^\.[^.]+\.layers\.\d+(?:\.children\.\d+)*\.text\.(?:lines|sourceLines)\.\d+\.(?:runs\.\d+|label\.run)\.(?:text|display)$/u

export function onlyNoBreakSpaces(before, after) {
  let changed = false
  const compare = (left, right, at) => {
    if (left === right) return true
    if (typeof left === "string" && typeof right === "string") {
      if (!runText.test(at) || left.length !== right.length) return false
      for (let i = 0; i < left.length; i++) {
        if (left[i] === right[i]) continue
        if (left[i] !== " " || right[i] !== "\u00a0") return false
        changed = true
      }
      return true
    }
    if (typeof left !== "object" || typeof right !== "object" || left === null || right === null) return false
    if (Array.isArray(left) !== Array.isArray(right)) return false
    const keys = Object.keys(left)
    return (
      keys.length === Object.keys(right).length &&
      keys.every((key) => Object.hasOwn(right, key) && compare(left[key], right[key], `${at}.${key}`))
    )
  }
  return compare(before, after, "") && changed
}

export function spaceChange(then, now) {
  const estimatedSpaces = onlyNoBreakSpaces(then.drawings, now.drawings)
  const paintedSpaces = onlyNoBreakSpaces(then.paintedDrawing, now.paintedDrawing)
  if (!estimatedSpaces && !paintedSpaces) {
    if (then.painted !== undefined && now.painted !== undefined && !isDeepStrictEqual(then.painted, now.painted))
      return { stale: "painted line breaks changed" }
    return undefined
  }
  if (then.painted === undefined || now.painted === undefined)
    return { stale: then.paintError ?? now.paintError ?? "the painted line comparison was unavailable" }
  if (!isDeepStrictEqual(then.painted, now.painted)) return { stale: "painted line breaks changed" }
  return { same: true }
}

export function paintedProofs(repo, run) {
  const cached = new Map()
  let built = false
  let builtHistory
  const build = (checkout) => run("pnpm", ["exec", "tsc", "-b", "apps/api"], checkout)
  const failed = (names, paintError) => Object.fromEntries(names.map((name) => [name, { paintError }]))
  const read = (checkout, variant, names, includeDrawings) => {
    try {
      return JSON.parse(
        run(
          process.execPath,
          [
            path.join(repo, "tooling/judge/judge-painted.mjs"),
            checkout,
            JSON.stringify({ variant: variant ?? undefined, includeDrawings }),
            ...names,
          ],
          repo,
        ),
      )
    } catch (error) {
      const reason = error.stderr
        ?.trim()
        .split("\n")
        .find((line) => line.startsWith("Error:"))
      return failed(names, reason ?? "the painted line comparison failed")
    }
  }
  return (checkout, code, variant, jobs) => {
    const candidates = jobs.filter(
      ({ filed, previous, current }) =>
        previous !== undefined && previous.own === filed.definition && previous.definition !== current.definition,
    )
    const names = [...new Set(candidates.map(({ verdict }) => verdict.block))]
    if (names.length === 0) return { previous: {}, current: {} }
    const includeDrawings = [
      ...new Set(
        candidates
          .filter(({ previous, current }) => !onlyNoBreakSpaces(previous.drawings, current.drawings))
          .map(({ verdict }) => verdict.block),
      ),
    ]
    if (!built) {
      build(repo)
      built = true
    }
    const key = (name) => JSON.stringify([variant, name])
    const missing = names.filter(
      (name) =>
        !cached.has(key(name)) ||
        (includeDrawings.includes(name) && cached.get(key(name)).paintedDrawing === undefined),
    )
    if (missing.length > 0)
      for (const [name, proof] of Object.entries(read(repo, variant, missing, includeDrawings)))
        cached.set(key(name), proof)
    const current = Object.fromEntries(names.map((name) => [name, cached.get(key(name))]))
    try {
      if (builtHistory !== code) {
        for (const folder of ["apps/api", "packages/fonts"])
          rmSync(path.join(checkout, folder, "dist"), { recursive: true, force: true })
        build(checkout)
        builtHistory = code
      }
      return { current, previous: read(checkout, variant, names, includeDrawings) }
    } catch {
      return { current, previous: failed(names, "the judged painter could not build") }
    }
  }
}
