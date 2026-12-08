import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const shapesFile = "packages/catalog/src/deck-format.test.ts"
export const formatFile = "packages/catalog/src/deck-format.ts"

export const readShapes = (source) => {
  if (source === undefined) return undefined
  const block = /const shapes[^=]*=\s*\{([^}]*)\}/.exec(source)
  if (block === null) return {}
  return Object.fromEntries(
    [...block[1].matchAll(/(\d+)\s*:\s*"([0-9a-f]+)"/g)].map(([, format, hash]) => [format, hash]),
  )
}

export const changedShapes = ({ base, head }) => {
  if (base === undefined || head === undefined) return []
  return Object.keys(base)
    .filter((format) => head[format] !== base[format])
    .toSorted((left, right) => Number(left) - Number(right))
}

export const shapesFault = (kept) => {
  const changed = changedShapes(kept)
  if (changed.length === 0) return undefined
  return `${shapesFile} changed the stored shape of deck format ${changed.join(", ")}. A tab on that format's code still reads decks by it, so its line never changes: raise deckFormat and add a new line instead.`
}

const constant = (source, name) => {
  const found = new RegExp(`export const ${name} = (\\d+)`).exec(source)
  return found === null ? undefined : Number(found[1])
}

export const readFormats = (source) => {
  if (source === undefined) return undefined
  const reads = constant(source, "deckFormat")
  return reads === undefined ? undefined : { reads, stamped: constant(source, "stampedFormat") ?? reads }
}

export const stampFault = ({ base, head }) => {
  if (base === undefined || head === undefined || head.stamped <= base.reads) return undefined
  return `${formatFile} stamps deck format ${String(head.stamped)}, but main's code reads only up to ${String(base.reads)}. The web app and the API deploy side by side, so a tab served main's code would refuse every answer and stop saving. Land the readers with deckFormat ${String(head.stamped)} first, and raise stampedFormat in its own change once they are live.`
}

const git = (root, args) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })

const sourceAt = (root, revision, file = shapesFile) => {
  try {
    return git(root, ["show", `${revision}:${file}`])
  } catch {
    return undefined
  }
}

export const shapesFaultAt = (root, revision = "HEAD") => {
  let base
  try {
    base = git(root, ["merge-base", "origin/main", revision]).trim()
  } catch {
    return undefined
  }
  return (
    shapesFault({ base: readShapes(sourceAt(root, base)), head: readShapes(sourceAt(root, revision)) }) ??
    stampFault({
      base: readFormats(sourceAt(root, base, formatFile)),
      head: readFormats(sourceAt(root, revision, formatFile)),
    })
  )
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const fault = shapesFaultAt(path.resolve(path.dirname(self), "../.."))
  if (fault !== undefined) {
    console.error(fault)
    process.exit(1)
  }
}
