import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16)

const treeAt = (repo) => {
  const words = execFileSync("git", ["status", "--porcelain=v2", "--branch"], { cwd: repo, encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
  return {
    head: words.find((line) => line.startsWith("# branch.oid "))?.slice("# branch.oid ".length),
    dirty: words.some((line) => !line.startsWith("#")),
  }
}

const installed = (repo) => {
  try {
    return hash(readFileSync(path.join(repo, "node_modules/.pnpm/lock.yaml")))
  } catch (error) {
    if (error.code === "ENOENT") return "none"
    throw error
  }
}

const lines = (file) => {
  try {
    return readFileSync(file, "utf8").split("\n").slice(0, -1)
  } catch (error) {
    if (error.code === "ENOENT") return []
    throw error
  }
}

const parsed = (line) => {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

export const notForMany = "not run for many blocks"

const broken = ({ boxes }) => boxes.some((box) => box.status === "NOT RUN" && !box.evidence.startsWith(notForMany))

export function savedRun({ repo, base, names, only, home = os.homedir() }) {
  const { head, dirty } = treeAt(repo)
  const facts = {
    HEAD: head,
    "the base": base,
    node: process.version,
    "the installed packages": installed(repo),
    "the judged styles": process.env.AIRDESIGN_STYLES ?? "default",
  }
  const file = path.join(
    home,
    "tmp",
    "prove",
    "stopped",
    `${hash(JSON.stringify([repo, names, only ?? "every box"]))}.jsonl`,
  )
  const [first, ...rest] = lines(file).map(parsed)
  const changed = Object.keys(facts).filter((name) => first?.facts?.[name] !== facts[name])
  const held = rest.filter((each) => each !== undefined && !broken(each))
  const usable = !dirty && first !== undefined && changed.length === 0
  let saving = !dirty
  let count = 0
  return {
    dirty,
    held: usable ? held : [],
    refused: dirty || first === undefined || changed.length === 0 ? undefined : `${changed.join(" and ")} changed`,
    start(kept) {
      if (!saving) return
      count = kept.length
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, [{ facts }, ...kept].map((each) => `${JSON.stringify(each)}\n`).join(""))
    },
    save(done) {
      const now = treeAt(repo)
      saving = now.head === head && !now.dirty
      if (!saving) return false
      appendFileSync(file, `${JSON.stringify(done)}\n`)
      count += 1
      return true
    },
    saving: () => saving,
    count: () => count,
    end() {
      if (!dirty) rmSync(file, { force: true })
    },
  }
}
