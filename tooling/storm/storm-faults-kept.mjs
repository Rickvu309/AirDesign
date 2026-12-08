import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const faultsFile = "tests/storm/faults.json"

const faultOf = ({ rule, kind, field }) => JSON.stringify([rule, kind ?? null, field ?? null])

const sameTrace = (one, two) => JSON.stringify(one) === JSON.stringify(two)

export function lostFaults({ base, head }) {
  const stepless = (head?.tracked ?? []).flatMap((entry) =>
    Number.isSafeInteger(entry.step) ? [] : [`"${entry.id}" names no step`],
  )
  if (base === undefined) return stepless
  const tracked = new Map((head?.tracked ?? []).map((entry) => [entry.id, entry]))
  const fixed = new Map((head?.fixed ?? []).map((entry) => [entry.id, entry]))
  const lost = [...stepless]
  for (const entry of base.tracked) {
    const now = tracked.get(entry.id) ?? fixed.get(entry.id)
    if (now === undefined) lost.push(`"${entry.id}" is gone`)
    else if (faultOf(now) !== faultOf(entry)) lost.push(`"${entry.id}" now names another fault`)
    else if (fixed.has(entry.id) && !sameTrace(now.trace, entry.trace))
      lost.push(`"${entry.id}" moved to "fixed" with another trace`)
  }
  for (const entry of base.fixed) {
    const now = fixed.get(entry.id)
    if (now === undefined) lost.push(`"${entry.id}" left "fixed"`)
    else if (faultOf(now) !== faultOf(entry)) lost.push(`"${entry.id}" now names another fault`)
    else if (!sameTrace(now.trace, entry.trace)) lost.push(`"${entry.id}" has another trace in "fixed"`)
  }
  return lost
}

export const faultsFault = (files) => {
  const lost = lostFaults(files)
  if (lost.length === 0) return undefined
  return `${faultsFile}: ${lost.join(", ")}. An entry leaves "tracked" only when its fault is fixed, and then moves to "fixed" with the same trace, which pnpm storm replays as a passing test. A fixed trace stays as it is. A tracked entry names the step its trace fails at, and excuses only that trace failing with its rule, kind and field at that step.`
}

const git = (root, args) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })

const faultsAt = (root, revision) => {
  try {
    return JSON.parse(git(root, ["show", `${revision}:${faultsFile}`]))
  } catch {
    return undefined
  }
}

export const faultsFaultAt = (root) => {
  let base
  try {
    base = git(root, ["merge-base", "origin/main", "HEAD"]).trim()
  } catch {
    return undefined
  }
  return faultsFault({ base: faultsAt(root, base), head: faultsAt(root, "HEAD") })
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const fault = faultsFaultAt(path.resolve(path.dirname(self), "..", ".."))
  if (fault !== undefined) {
    console.error(fault)
    process.exit(1)
  }
}
