import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const stampFile = "packages/catalog/src/reload-stamp.json"
export const themesFolder = "packages/taste/files/procedures/choose-style/styles/"

export const readStamp = (source) => {
  if (source === undefined) return undefined
  try {
    const { stamp, oldTabsSafe } = JSON.parse(source)
    return { stamp, safe: oldTabsSafe }
  } catch {
    return undefined
  }
}

export const stampFault = ({ changed, base, head }) => {
  if (base === undefined || head === undefined) return undefined
  if (head.stamp < base.stamp)
    return `${stampFile} lowers the reload stamp from ${String(base.stamp)} to ${String(head.stamp)}. It never goes down: a tab on the higher build would never hear that it is old.`
  const theme = changed.find((file) => file.startsWith(themesFolder))
  if (theme === undefined || head.stamp > base.stamp) return undefined
  if (typeof head.safe === "string" && head.safe.trim() !== "" && head.safe !== base.safe) return undefined
  return `${theme} changed the themes. A tab opened before this deploy names and draws a deck's theme from its own list, and writes that theme's values into blocks it inserts: move "stamp" in ${stampFile} so those tabs reload, or say on its "oldTabsSafe" line why old tabs are safe.`
}

const git = (root, args) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })

const sourceAt = (root, revision) => {
  try {
    return git(root, ["show", `${revision}:${stampFile}`])
  } catch {
    return undefined
  }
}

export const stampFaultAt = (root, revision = "HEAD") => {
  let base
  try {
    base = git(root, ["merge-base", "origin/main", revision]).trim()
  } catch {
    return undefined
  }
  const changed = git(root, ["diff", "--name-only", base, revision]).split("\n").filter(Boolean)
  return stampFault({ changed, base: readStamp(sourceAt(root, base)), head: readStamp(sourceAt(root, revision)) })
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const fault = stampFaultAt(path.resolve(path.dirname(self), "../.."))
  if (fault !== undefined) {
    console.error(fault)
    process.exit(1)
  }
}
