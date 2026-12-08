import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import YAML from "yaml"
import { followsMoves, importingCode, resolverAt } from "./prove-imports.mjs"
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

const noneMade = { fresh: false, whole: new Set(), doors: new Set(), sources: new Set() }

const doorShape = /^(?:export (?:type )?(?:\*|\{[\w$\s,]*\}) from "[\w@./-]+"\n)+$/

export const isDoorShaped = (text) => doorShape.test(text)

const regenEntry = "tooling/regen/regen.mjs"
const regenTools = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"]
const relativeImports = (text, file) =>
  [...text.matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+)"/g)].map((found) =>
    path.posix.join(path.posix.dirname(file), found[1]),
  )

export const importClosure = (repo, entries, follow = relativeImports) => {
  const seen = new Set()
  const visit = (file) => {
    if (seen.has(file) || !existsSync(path.join(repo, file)) || !statSync(path.join(repo, file)).isFile()) return
    seen.add(file)
    for (const next of follow(readFileSync(path.join(repo, file), "utf8"), file)) visit(next)
  }
  for (const entry of entries) visit(entry)
  return seen
}

export const generatorSources = (repo) => new Set([...importClosure(repo, [regenEntry]), ...regenTools])

export const unexplained = (ctx, files, made = noneMade) => {
  if (files.length === 0) return { explained: [], generated: [], followed: [], left: [] }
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
  let edit
  const generatorEdit = () => {
    edit ??= {
      file: git(["diff", "--name-only", "-z", "--no-renames", ctx.base, "HEAD"])
        .split("\0")
        .filter((file) => made.sources.has(file) || file.startsWith("patches/"))
        .find((file) => rewritten(at(ctx.base, file) ?? "", file, moves) !== at("HEAD", file)),
    }
    return edit.file
  }
  const madeWhy = (file) => {
    const head = at("HEAD", file)
    if (head === undefined) return `${file} was removed`
    if (made.doors.has(file) && !isDoorShaped(head))
      return `${file} holds more than the re-export lines ts-packwerk writes`
    const edit = generatorEdit()
    if (edit !== undefined) return `${file} is generated, and this change edits the generator in ${edit}`
    return made.fresh ? undefined : `${file} is generated, and regen --check did not pass`
  }
  const resolvers = new Map()
  const resolverOf = (commit) => {
    if (!resolvers.has(commit)) {
      const tracked = new Set(
        git(["ls-tree", "-r", "-z", commit])
          .split("\0")
          .map((row) => row.slice(row.indexOf("\t") + 1)),
      )
      resolvers.set(
        commit,
        resolverAt(tracked, (file) => at(commit, file)),
      )
    }
    return resolvers.get(commit)
  }
  const rewriteWhy = (file) => {
    const [base, head] = [at(ctx.base, file), at("HEAD", file)]
    const why = onlyRewrites({ file, base, head, moves, globs })
    if (why === undefined || isCited(file, globs) || !importingCode.test(file)) return { why }
    const follows = followsMoves({
      file,
      base,
      head,
      moves,
      resolveBase: resolverOf(ctx.base),
      resolveHead: resolverOf("HEAD"),
    })
    return { why: follows === undefined ? undefined : `${why}, and ${follows}`, imports: true }
  }
  const explained = []
  const generated = []
  const followed = []
  const left = []
  for (const file of files) {
    const isMade = made.whole.has(file)
    const { why, imports } = modes.has(file)
      ? { why: `${file} changes its file mode` }
      : isMade
        ? { why: madeWhy(file) }
        : rewriteWhy(file)
    if (why !== undefined) left.push({ file, why })
    else if (isMade) generated.push(file)
    else if (imports) followed.push(file)
    else explained.push(file)
  }
  return { explained, generated, followed, left }
}

export const madeFiles = async (ctx, strays) => {
  const { doorFiles, wholeOutputs } = await import("../../../../tooling/regen/generators.mjs")
  const whole = new Set(wholeOutputs)
  const fresh = strays.some((file) => whole.has(file)) && (await ctx.regen?.())?.status === "PASS"
  return { fresh, whole, doors: new Set(doorFiles), sources: generatorSources(ctx.repo) }
}

const touchesCommand = (base) => ["pnpm", ["--silent", "exec", "ts-packwerk", "touches", "--base", base]]

export const touches = async (ctx) => {
  const { loadWorkspace } = await import("ts-packwerk")
  const known = new Set((await loadWorkspace(ctx.repo)).packs.map(({ name }) => name))
  const unknown = ctx.packs.filter((name) => !known.has(name))
  if (unknown.length > 0) return { status: "FAIL", evidence: `--packs names no pack: ${unknown.join(", ")}` }
  const fork = execFileSync("git", ["merge-base", ctx.base, "HEAD"], { cwd: ctx.repo, encoding: "utf8" }).trim()
  const [command, args] = touchesCommand(fork)
  const ran = await ctx.exec([command, [...args, "--json"]])
  const json = ran.output.slice(ran.output.indexOf("{"))
  if (ran.status !== 0 || !json.startsWith("{")) return { status: "NOT RUN", evidence: `touches: ${tail(ran.output)}` }
  const { packs, outside } = JSON.parse(json)
  const named = new Set(ctx.packs)
  const filesOf = ({ public: open, private: closed }) => [...open, ...closed]
  const extra = packs.filter(({ pack }) => !named.has(pack))
  const strays = [...outside, ...extra.flatMap(filesOf)]
  const made = await madeFiles(ctx, strays)
  const { explained, generated, followed, left } = unexplained({ ...ctx, base: fork }, strays, made)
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
  const imports = followed.length > 0 ? `; imports that follow a moved file only in ${followed.join(", ")}` : ""
  const regenerated = generated.length > 0 ? `; generated, with regen --check clean: ${generated.join(", ")}` : ""
  return {
    status: "PASS",
    evidence: `${String(inNamed.flatMap(filesOf).length)} files in ${inNamed.map(({ pack }) => pack).join(", ") || "no pack"}${rewrites}${imports}${regenerated}`,
  }
}
