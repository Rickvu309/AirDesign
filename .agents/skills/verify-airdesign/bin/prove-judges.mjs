import { execFileSync } from "node:child_process"
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import YAML from "yaml"
import { commitResolver, followsMoves, importingCode, resolvedRelatives } from "./prove-imports.mjs"
import { importClosure, renamesIn, rewritten } from "./prove-touches.mjs"

export const judgeFolders = [
  ".agents/skills/verify-airdesign",
  "tooling/regen",
  "tooling/skiair",
  "tooling/where",
  "tooling/storm",
]
const ciChecks = ["tooling/bar/bar.mjs"]
const pinned = ["ts-packwerk", "skiair"]
const lockfile = "pnpm-lock.yaml"

const inFolders = (file) => judgeFolders.some((folder) => file.startsWith(`${folder}/`))

const filesUnder = (repo, folder) =>
  readdirSync(path.join(repo, folder), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(repo, `${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
  )

const scriptsNamed = (text, scripts) =>
  [...text.matchAll(/"([\w:-]+)"/g)].map((found) => found[1]).filter((name) => Object.hasOwn(scripts, name))

const judgeFollow = (scripts) => (text, file) => [
  ...[...text.matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+)"/g)].map((found) =>
    path.posix.join(path.posix.dirname(file), found[1]),
  ),
  ...(inFolders(file)
    ? [
        ...[...text.matchAll(/["`]((?:scripts|tooling)\/[\w./-]+\.mjs)["`]/g)].map((found) => found[1]),
        ...scriptsNamed(text, scripts).flatMap((name) =>
          [...scripts[name].matchAll(/node ([\w./-]+\.m?js)/g)].map((found) => found[1]),
        ),
      ]
    : []),
]

export const judgingCode = (repo, scripts) =>
  importClosure(
    repo,
    [...judgeFolders.flatMap((folder) => filesUnder(repo, folder)).filter((file) => /\.mjs$/.test(file)), ...ciChecks],
    judgeFollow(scripts),
  )

const lockBlocks = (text) => {
  const lines = (text ?? "").split("\n")
  const kept = []
  for (let at = 0; at < lines.length; at += 1) {
    const [, indent] = /^(\s*)['"]?(?:ts-packwerk|skiair)[@:'"]/.exec(lines[at]) ?? []
    if (indent === undefined) continue
    kept.push(lines[at].trim())
    while (at + 1 < lines.length && lines[at + 1].trim() !== "" && /^\s*/.exec(lines[at + 1])[0].length > indent.length)
      kept.push(lines[(at += 1)].trim())
  }
  return kept.join("\n")
}

const formattable = /\.(?:[cm]?[jt]sx?|json)$/

const formatted = (repo, file, text) => {
  if (!formattable.test(file)) return text
  try {
    return execFileSync(path.join(repo, "node_modules/.bin/oxfmt"), ["--stdin-filepath", file], {
      cwd: repo,
      input: text,
      encoding: "utf8",
      maxBuffer: 64 * 2 ** 20,
      stdio: ["pipe", "pipe", "ignore"],
    })
  } catch {
    return text
  }
}

const json = (text) => (text === undefined ? {} : JSON.parse(text))

const pinsOf = (text) => {
  const read = json(text)
  return Object.fromEntries(
    pinned.map((name) => [
      name,
      ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].map(
        (field) => read[field]?.[name] ?? null,
      ),
    ]),
  )
}

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)

export const selfEdit = ({ repo, fork }) => {
  const git = (args) =>
    execFileSync("git", args, {
      cwd: repo,
      encoding: "utf8",
      maxBuffer: 64 * 2 ** 20,
      stdio: ["ignore", "pipe", "pipe"],
    })
  const at = (commit, file) => {
    try {
      return git(["show", `${commit}:${file}`])
    } catch {
      return undefined
    }
  }
  const changed = git(["diff", "--name-only", "-z", "--no-renames", fork, "HEAD"]).split("\0").filter(Boolean)
  const moves = renamesIn(git(["diff", "-M", "--name-status", "-z", fork, "HEAD"]))
  const headPackage = json(at("HEAD", "package.json"))
  const basePackage = json(at(fork, "package.json"))
  const scripts = headPackage.scripts ?? {}
  const judges = judgingCode(repo, scripts)
  const resolverOf = commitResolver(git, at)
  const movedTo = new Map(moves)
  const movedFrom = new Map(moves.map(([from, to]) => [to, from]))
  const followsOnly = (file) => {
    const was = movedFrom.get(file) ?? file
    const base = at(fork, was)
    const head = at("HEAD", file)
    if (base === undefined || head === undefined) return false
    const raw = rewritten(base, file, moves)
    const shapes = [...new Set([raw, formatted(repo, file, raw)])]
    if (was !== file) {
      const there = resolvedRelatives(head, path.posix.dirname(file))
      return shapes.some((shape) => resolvedRelatives(shape, path.posix.dirname(was), moves) === there)
    }
    if (shapes.includes(head)) return true
    if (!importingCode.test(file)) return false
    const resolve = { resolveBase: resolverOf(fork), resolveHead: resolverOf("HEAD") }
    return shapes.some((paths) => followsMoves({ file, was, base: paths, head, moves, ...resolve }) === undefined)
  }
  const onlyMoved = (file) => followsOnly(movedTo.get(file) ?? file)
  for (const file of changed) {
    if ((judges.has(file) || inFolders(file)) && !onlyMoved(file))
      return `${file} is part of the code that judges this change`
    if (file === "package.json") {
      if (!same(pinsOf(at(fork, file)), pinsOf(at("HEAD", file))))
        return `package.json changes the pinned ${pinned.join(" or ")}`
      const named = new Set(
        [...judges]
          .filter(inFolders)
          .flatMap((judge) => scriptsNamed(readFileSync(path.join(repo, judge), "utf8"), scripts)),
      )
      const followed = (name) => rewritten(basePackage.scripts?.[name] ?? "", file, moves) === scripts[name]
      const script = [...named].find((name) => basePackage.scripts?.[name] !== scripts[name] && !followed(name))
      if (script !== undefined) return `package.json changes the "${script}" script a box runs`
    }
    if (file === lockfile && lockBlocks(at(fork, file)) !== lockBlocks(at("HEAD", file)))
      return `${lockfile} changes the locked ${pinned.join(" or ")}`
    if (file === "packwerk.yml") {
      const cited = (text) => YAML.parse(text ?? "")?.cited ?? []
      if (!same(cited(rewritten(at(fork, file) ?? "", file, moves)), cited(at("HEAD", file))))
        return "packwerk.yml changes its cited list"
    }
  }
  return undefined
}

export const judgesBox = (ctx) => {
  const judge = selfEdit({ repo: ctx.repo, fork: ctx.git(["merge-base", ctx.base, "HEAD"]) })
  if (judge === undefined) return { status: "PASS", evidence: "no file that judges this change is edited" }
  const rerun = "none: a reviewer reads this change"
  return { status: "NOT RUN", evidence: `${judge}, so a reviewer reads this change`, rerun }
}
