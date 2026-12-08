import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import YAML from "yaml"
import { tail } from "./prove-readers.mjs"

const toolCited = ["packwerk.yml", "**/pack.yml", "**/pack_todo.yml"]

export const citedGlobs = (repo) => {
  const raw = YAML.parse(readFileSync(path.join(repo, "packwerk.yml"), "utf8")) ?? {}
  return [...toolCited, ...(Array.isArray(raw.cited) ? raw.cited.filter((glob) => typeof glob === "string") : [])]
}

export const isCited = (file, globs) => globs.some((glob) => path.posix.matchesGlob(file, glob))

export const renamesIn = (nameStatus) => {
  const words = nameStatus.split("\0")
  const moves = []
  for (let at = 0; at < words.length;) {
    const letter = words[at]?.[0]
    if (letter === "R" || letter === "C") {
      if (letter === "R") moves.push([words[at + 1], words[at + 2]])
      at += 3
    } else at += 2
  }
  return moves
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const rewritten = (text, file, moves) => {
  const folder = path.posix.dirname(file)
  const forms = new Map()
  for (const [from, to] of moves) {
    forms.set(from, to)
    forms.set(path.posix.relative(folder, from), path.posix.relative(folder, to))
  }
  if (forms.size === 0) return text
  const olds = [...forms.keys()].sort((left, right) => right.length - left.length)
  const pattern = new RegExp(`(?<![\\w./-])(?:${olds.map(escaped).join("|")})(?![\\w.-])`, "g")
  return text.replace(pattern, (old) => forms.get(old))
}

export const modesChangedIn = (raw) => {
  const words = raw.split("\0")
  const changed = new Set()
  for (let at = 0; at + 1 < words.length; at += 2) {
    const [was, now] = words[at].slice(1).split(" ")
    if (was !== now && was !== "000000" && now !== "000000") changed.add(words[at + 1])
  }
  return changed
}

export const onlyRewrites = ({ file, base, head, moves, globs }) => {
  if (!isCited(file, globs)) return `${file} is not on packwerk.yml's cited list`
  if (base === undefined || head === undefined) return `${file} was ${base === undefined ? "added" : "removed"}`
  if (rewritten(base, file, moves) !== head) return `${file} changes more than the moved paths`
  return undefined
}

export const unexplained = (ctx, files) => {
  if (files.length === 0) return { explained: [], left: [] }
  const git = (args) =>
    execFileSync("git", args, {
      cwd: ctx.repo,
      encoding: "utf8",
      maxBuffer: 64 * 2 ** 20,
      stdio: ["ignore", "pipe", "pipe"],
    })
  const moves = renamesIn(git(["diff", "-M", "--name-status", "-z", ctx.base, "HEAD"]))
  const globs = citedGlobs(ctx.repo)
  const modes = modesChangedIn(git(["diff", "--raw", "-z", "--no-renames", ctx.base, "HEAD"]))
  const at = (commit, file) => {
    try {
      return git(["show", `${commit}:${file}`])
    } catch {
      return undefined
    }
  }
  const explained = []
  const left = []
  for (const file of files) {
    const why = modes.has(file)
      ? `${file} changes its file mode`
      : onlyRewrites({ file, base: at(ctx.base, file), head: at("HEAD", file), moves, globs })
    if (why === undefined) explained.push(file)
    else left.push({ file, why })
  }
  return { explained, left }
}

const touchesCommand = (base) => ["pnpm", ["--silent", "exec", "ts-packwerk", "touches", "--base", base]]

export const touches = async (ctx) => {
  const { loadWorkspace } = await import("ts-packwerk")
  const known = new Set((await loadWorkspace(ctx.repo)).packs.map(({ name }) => name))
  const unknown = ctx.packs.filter((name) => !known.has(name))
  if (unknown.length > 0) return { status: "FAIL", evidence: `--packs names no pack: ${unknown.join(", ")}` }
  const [command, args] = touchesCommand(ctx.base)
  const ran = await ctx.exec([command, [...args, "--json"]])
  const json = ran.output.slice(ran.output.indexOf("{"))
  if (ran.status !== 0 || !json.startsWith("{")) return { status: "NOT RUN", evidence: `touches: ${tail(ran.output)}` }
  const { packs, outside } = JSON.parse(json)
  const named = new Set(ctx.packs)
  const filesOf = ({ public: open, private: closed }) => [...open, ...closed]
  const extra = packs.filter(({ pack }) => !named.has(pack))
  const strays = [...outside, ...extra.flatMap(filesOf)]
  const { explained, left } = unexplained(ctx, strays)
  const leftOver = new Set(left.map(({ file }) => file))
  const stillOutside = outside.filter((file) => leftOver.has(file))
  const stillExtra = extra.filter((pack) => filesOf(pack).some((file) => leftOver.has(file)))
  const why = (file) => left.find((each) => each.file === file).why
  if (stillOutside.length > 0) return { status: "FAIL", evidence: `in no pack: ${stillOutside.map(why).join("; ")}` }
  if (stillExtra.length > 0)
    return {
      status: "FAIL",
      evidence: `outside --packs: ${stillExtra.map((pack) => `${pack.pack} (${why(filesOf(pack).find((file) => leftOver.has(file)))})`).join(", ")}`,
    }
  const inNamed = packs.filter(({ pack }) => named.has(pack))
  const rewrites = explained.length > 0 ? `; path rewrites only in ${explained.join(", ")}` : ""
  return {
    status: "PASS",
    evidence: `${String(inNamed.flatMap(filesOf).length)} files in ${inNamed.map(({ pack }) => pack).join(", ") || "no pack"}${rewrites}`,
  }
}
