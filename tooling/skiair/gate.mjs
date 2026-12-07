import { execFileSync, spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const gateUnitLimit = 40

const goldFile = /^packages\/taste\/gold\/(.+)\.gold\.json$/

export const gatePlan = (reached, changed, limit = gateUnitLimit) => {
  const ruled = "the drawing check for this change runs in ci; run it here with pnpm skiair:changed"
  if (reached === undefined) return { skip: `the change can reach every unit, so ${ruled}` }
  const units = [...new Set([...reached, ...changed.flatMap((file) => goldFile.exec(file)?.[1] ?? [])])].sort()
  if (units.length > limit)
    return { skip: `the change reaches ${String(units.length)} units, over the gate's ${String(limit)}, so ${ruled}` }
  return { units }
}

const git = (root, args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean)

export const changedSince = (root, against = "origin/main") => {
  const [base] = git(root, ["merge-base", "HEAD", against])
  return [
    ...new Set([
      ...git(root, ["diff", "--name-only", "--no-renames", base]),
      ...git(root, ["ls-files", "--others", "--exclude-standard"]),
    ]),
  ]
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
  const changed = changedSince(root)
  const { reach } = await import("./adapter.mjs")
  const plan = gatePlan(reach(changed), changed)
  if (plan.skip !== undefined) {
    console.log(plan.skip)
    process.exit(0)
  }
  if (plan.units.length === 0) {
    console.log(`no unit reached by ${String(changed.length)} changed files`)
    process.exit(0)
  }
  const ran = spawnSync("pnpm", ["exec", "skiair", "check", ...plan.units], { cwd: root, stdio: "inherit" })
  process.exit(ran.status ?? 1)
}
