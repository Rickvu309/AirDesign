import { execFileSync, spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { changedFiles } from "../../scripts/git-files.mjs"
import {
  RegenError,
  checkGenerators,
  exitCode,
  fixGenerators,
  reportText,
  selectGenerators,
  summary,
} from "./engine.mjs"
import { generators } from "./generators.mjs"

export const usage = [
  "usage: pnpm regen [--check] [--all] [--only <name>] [--base <ref>] [--dry-run] [--json]",
  "  pnpm regen            run each safe generator whose inputs changed since origin/main",
  "  pnpm regen --check    write nothing; list every stale derived file and exit 1 if any",
  "  pnpm regen --all      run every safe generator",
  "  pnpm regen --only <name>  run one generator",
  "  --dry-run             like the plain run, but write nothing",
].join("\n")

const flags = new Set(["--check", "--all", "--dry-run", "--json", "--help"])

export const parseArguments = (argv) => {
  const options = { base: "origin/main" }
  for (let index = 0; index < argv.length; index += 1) {
    const word = argv[index]
    if (word === "--only" || word === "--base") {
      const value = argv[index + 1]
      if (value === undefined || value.startsWith("--")) throw new RegenError(`${word} needs a value`)
      options[word.slice(2)] = value
      index += 1
    } else if (flags.has(word)) {
      options[word.slice(2).replace(/-(\w)/g, (_, letter) => letter.toUpperCase())] = true
    } else throw new RegenError(`unknown argument ${word}`)
  }
  if (options.check && options.dryRun) throw new RegenError("--check already writes nothing; drop --dry-run")
  return options
}

const refMissing = (base) => {
  const branch = /^origin\/(.+)$/.exec(base)?.[1]
  return branch === undefined
    ? `${base} is not a ref in this repository, so changed inputs cannot be found. Pass --base with a ref git branch -a lists`
    : `${base} is missing, so changed inputs cannot be found. Run: git fetch origin ${branch}`
}

const git = (root, args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()

export const contextFor = (root, base) => {
  let commit
  let changed
  const baseCommit = () => {
    if (commit === undefined) {
      try {
        git(root, ["rev-parse", "--verify", "--quiet", base])
      } catch {
        throw new RegenError(refMissing(base))
      }
      try {
        commit = git(root, ["merge-base", base, "HEAD"])
      } catch {
        throw new RegenError(`${base} shares no history with HEAD, so changed inputs cannot be found`)
      }
    }
    return commit
  }
  return {
    root,
    base,
    baseCommit,
    changed: () => {
      changed ??= changedFiles(root, baseCommit(), { untracked: true })
      return changed
    },
    run: (command) =>
      spawnSync(command[0], command.slice(1), { cwd: root, encoding: "utf8", env: { ...process.env, CI: "1" } }),
  }
}

export const regen = async ({ root, argv, table = generators, context }) => {
  const options = parseArguments(argv)
  if (options.help)
    return { text: options.json ? JSON.stringify({ mode: "--help", status: 0, usage }) : usage, status: 0 }
  const ctx = context ?? contextFor(root, options.base)
  const checking = options.check === true
  const everything = checking || options.all === true
  const changed = everything || options.only !== undefined ? [] : ctx.changed()
  const { selected, skipped } = selectGenerators(table, { all: everything, only: options.only, changed })
  const skippedEntry = (generator) => ({ generator: generator.name, why: `inputs unchanged since ${options.base}` })
  const mode = checking ? "--check" : options.dryRun ? "--dry-run" : "run"
  const entries = checking || options.dryRun ? await checkGenerators(selected, ctx) : await fixGenerators(selected, ctx)
  const counts = summary({ entries, selected, skipped })
  const status = exitCode(counts)
  const text = options.json
    ? JSON.stringify({ mode, status, counts, entries, skipped: skipped.map(skippedEntry) })
    : reportText({ entries, counts, mode, skipped: skipped.map(skippedEntry) })
  return { text, status }
}

export const main = async (input) => {
  try {
    const { text, status } = await regen(input)
    return { stdout: text, stderr: "", status }
  } catch (error) {
    const fault = !(error instanceof RegenError)
    if (input.argv.includes("--json"))
      return {
        stdout: JSON.stringify({ status: 2, error: error.message, ...(fault ? { fault } : {}) }),
        stderr: "",
        status: 2,
      }
    const lines = [`regen: ${error.message}`]
    if (fault) lines.push("regen: this is a fault in regen itself; its folder is tooling/regen")
    return { stdout: "", stderr: lines.join("\n"), status: 2 }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
  const { stdout, stderr, status } = await main({ root, argv: process.argv.slice(2) })
  if (stdout !== "") console.log(stdout)
  if (stderr !== "") console.error(stderr)
  process.exitCode = status
}
