import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const ledgerFile = "packages/taste/files/blocks/names.json"

export const droppedNames = ({ base, head }) => {
  if (base === undefined || head === undefined) return []
  return Object.keys(base)
    .filter((name) => !Object.hasOwn(head, name))
    .toSorted()
}

export const namesFault = (ledgers) => {
  const dropped = droppedNames(ledgers)
  if (dropped.length === 0) return undefined
  return `${ledgerFile} lost ${dropped.map((name) => `"${name}"`).join(", ")}. Saved decks still hold a shipped block name, so its line stays: point it at the block's new name, or at null when the block is retired.`
}

const git = (root, args) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })

const ledgerAt = (root, revision) => {
  try {
    return JSON.parse(git(root, ["show", `${revision}:${ledgerFile}`]))
  } catch {
    return undefined
  }
}

export const namesFaultAt = (root) => {
  let base
  try {
    base = git(root, ["merge-base", "origin/main", "HEAD"]).trim()
  } catch {
    return undefined
  }
  return namesFault({ base: ledgerAt(root, base), head: ledgerAt(root, "HEAD") })
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const fault = namesFaultAt(path.resolve(path.dirname(self), "../.."))
  if (fault !== undefined) {
    console.error(fault)
    process.exit(1)
  }
}
