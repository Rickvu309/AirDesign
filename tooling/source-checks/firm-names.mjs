import { createHash, randomBytes } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"

const self = fileURLToPath(import.meta.url)
const hashesFile = path.join(path.dirname(self), "firm-names.json")
const word = /[\p{L}\p{N}]+(?:&(?![\p{L}\p{N}]))?/gu
const hashOf = (salt, text) => createHash("sha256").update(`${salt}\n${text}`).digest("hex").slice(0, 20)
const plain = (text) => (/[^\x00-\x7f]/.test(text) ? text.normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "") : text)
const sorted = (salt, list) => [...new Set(list.map((text) => hashOf(salt, text)))].sort()

export function hashNames(lines, salt) {
  const names = lines.map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("#"))
  const exact = names.filter((name) => name !== name.toLowerCase()).map((name) => `=${name}`)
  const folded = names.filter((name) => name === name.toLowerCase()).map((name) => name.match(word) ?? [])
  const long = folded.filter((words) => words.length > 1)
  return {
    salt,
    words: sorted(salt, [...folded.filter((words) => words.length === 1).map(([one]) => one), ...exact]),
    starts: sorted(
      salt,
      long.map(([first]) => first),
    ),
    runs: sorted(
      salt,
      long.map((words) => words.join(" ")),
    ),
  }
}

export function nameFinder({ salt, words, starts, runs }) {
  const [named, opens, joined] = [words, starts, runs].map((list) => new Set(list))
  const kinds = new Map()
  const kindOf = (each) => {
    if (kinds.has(each)) return kinds.get(each)
    const lower = each.toLowerCase()
    const name = named.has(hashOf(salt, lower)) || named.has(hashOf(salt, `=${each}`))
    const kind = name ? "name" : opens.has(hashOf(salt, lower)) ? "start" : "none"
    kinds.set(each, kind)
    return kind
  }
  const endOf = (list, at) => {
    const kind = kindOf(list[at])
    if (kind !== "start") return kind === "name" ? at : -1
    for (let last = at + 1; last < Math.min(at + 3, list.length); last++) {
      const run = list.slice(at, last + 1).join(" ")
      if (joined.has(hashOf(salt, run.toLowerCase()))) return last
    }
    return -1
  }
  return (file, text) => {
    const source = plain(text)
    const list = source.match(word) ?? []
    const hits = []
    for (let at = 0; at < list.length; at++) if (endOf(list, at) >= 0) hits.push([at, endOf(list, at)])
    const matches = hits.length === 0 ? [] : [...source.matchAll(word)]
    return hits.map(([at, end]) => {
      const line = source.slice(0, matches[at].index).split("\n").length
      const text = source.slice(matches[at].index, matches[end].index + list[end].length).replace(/\s+/g, " ")
      return `${file}:${String(line)}: "${text}" names a consulting firm or the vendor that sells its look.`
    })
  }
}

export const namesFirm = () => {
  const find = nameFinder(JSON.parse(fs.readFileSync(hashesFile, "utf8")))
  return (text) => find("text", text).length > 0
}

export function scanNames(root, hashes) {
  const faultsIn = nameFinder(hashes)
  return worktreeFiles(root).flatMap((file) => {
    const bytes = fs.readFileSync(path.join(root, file))
    const named = faultsIn(file, file).map((fault) => fault.replace(/:1: /, ": its name "))
    return [...named, ...(bytes.subarray(0, 8000).includes(0) ? [] : faultsIn(file, bytes.toString("utf8")))]
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const hashes = fs.existsSync(hashesFile) ? JSON.parse(fs.readFileSync(hashesFile, "utf8")) : {}
  if (process.argv[2] === "--hash") {
    const lines = fs.readFileSync(process.argv[3], "utf8").split("\n")
    const named = hashNames(lines, hashes.salt ?? randomBytes(16).toString("hex"))
    fs.writeFileSync(hashesFile, `${JSON.stringify(named, null, 2)}\n`)
  } else {
    const faults = scanNames(path.resolve(path.dirname(self), "../.."), hashes)
    for (const fault of faults) console.error(fault)
    if (faults.length > 0) {
      console.error(`${String(faults.length)} firm names in the tree. Say what the page does, not whose it is.`)
      console.error("The rule and how to change the list: tooling/source-checks/firm-names.rule.md")
      process.exit(1)
    }
  }
}
