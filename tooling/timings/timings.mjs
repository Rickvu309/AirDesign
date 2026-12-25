import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { journeyFolder, journeyNameOf, journeySecondsName } from "../../tests/journeys/journey-shards.mjs"
import { knowsMain } from "../gate/checked.mjs"
import { changedFiles, renamedFiles } from "../shared/git-files.mjs"
import {
  atRecordedPace,
  foldedSeconds,
  keepMeasured,
  measuredName,
  specFolder,
  specSecondsName,
  unitDrift,
} from "./spec-seconds.mjs"
import { readUnitSeconds, unitSecondsFile, unitTestFiles } from "../test-selection/unit-test-files.mjs"
import { unitSecondsResult } from "./vitest-metrics.mjs"

export const timingsCommand = "pnpm timings"

const journeyNames = (root) => {
  const folder = path.join(root, journeyFolder)
  return fs.existsSync(folder) ? fs.readdirSync(folder).map(journeyNameOf).filter(Boolean) : []
}

export const timingRecords = [
  {
    record: `${specFolder}/${specSecondsName}`,
    flat: false,
    exists: (root) => (name) => fs.existsSync(path.join(root, specFolder, name)),
  },
  {
    record: unitSecondsFile,
    flat: true,
    drift: unitDrift,
    exists: (root) => (name) => fs.existsSync(path.join(root, name)),
  },
  {
    record: `tests/journeys/${journeySecondsName}`,
    flat: true,
    exists: (root) => {
      const names = journeyNames(root)
      return (name) => names.includes(name)
    },
  },
]

const recordFiles = timingRecords.map(({ record }) => record)

export const foldTimings = (root) =>
  timingRecords.flatMap(({ record, flat, exists, drift }) => {
    const measuredFile = path.join(root, measuredName(record))
    const recordFile = path.join(root, record)
    if (!fs.existsSync(measuredFile) || !fs.existsSync(recordFile)) return []
    const before = fs.readFileSync(recordFile, "utf8")
    const kept = JSON.parse(before)
    const folded = foldedSeconds({
      record: flat ? { seconds: kept } : kept,
      measured: JSON.parse(fs.readFileSync(measuredFile, "utf8")),
      exists: exists(root),
      drift,
    })
    const after = `${JSON.stringify(flat ? folded.seconds : folded, null, 2)}\n`
    if (after !== before) fs.writeFileSync(recordFile, after)
    fs.rmSync(measuredFile)
    return [{ record, changed: after !== before }]
  })

export const keepCiUnitSeconds = (root, downloaded) => {
  const files = fs
    .readdirSync(downloaded, { recursive: true })
    .filter((file) => path.basename(file) === path.basename(unitSecondsResult))
  const recorded = readUnitSeconds(root)
  const seconds = Object.assign(
    {},
    ...files.map((file) =>
      atRecordedPace(JSON.parse(fs.readFileSync(path.join(downloaded, file), "utf8")).seconds, recorded),
    ),
  )
  if (files.length > 0) keepMeasured(path.join(root, measuredName(unitSecondsFile)), { seconds })
  return files.length
}

const github = (args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()

const downloadCiUnitSeconds = (root) => {
  const run = github([
    ..."run list --workflow ci.yml --event merge_group --status success --limit 1 --json databaseId".split(" "),
    "--jq",
    ".[0].databaseId // empty",
  ])
  if (run === "") return "no passing ci run in the merge queue"
  const downloaded = fs.mkdtempSync(path.join(os.tmpdir(), "unit-seconds-"))
  try {
    github(["run", "download", run, "--pattern", "unit-seconds-*", "--dir", downloaded])
    return `ci run ${run}: unit seconds from ${keepCiUnitSeconds(root, downloaded)} shards`
  } catch (error) {
    return `ci run ${run} gave no unit seconds: ${error.stderr?.trim() || error.message}`
  } finally {
    fs.rmSync(downloaded, { recursive: true, force: true })
  }
}

const tooling = (file) => file.startsWith("tooling/")

export const timingRefusals = (paths, first = {}) => {
  const records = paths.filter((file) => recordFiles.includes(file))
  if (paths.every((file) => recordFiles.includes(file) || tooling(file))) return []
  return records
    .filter((record) => record !== unitSecondsFile || Object.keys(first).length === 0)
    .map(
      (record) =>
        `${record} changed beside other files. A local test run measures into ${measuredName(record)}, and only \`${timingsCommand}\` writes ${record}, in a pull request that changes nothing else outside tooling/. Put it back with: git checkout origin/main -- ${record}`,
    )
}

const gitIn = (root) =>
  Object.assign(
    (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(),
    { root },
  )

const mainBase = (root) => gitIn(root)(["merge-base", "origin/main", "HEAD"])

export const changedPaths = (root, base = mainBase(root)) => changedFiles(root, base)

const specifiers =
  /\b(from|import|require|require\.resolve|vi\.(?:mock|doMock|unmock|doUnmock|importActual|importMock))(\s*\(?\s*)(["'])([^"'\n]*)\3/g

const bare = (file) => file.replace(/\.(?:d\.ts|[cm]?[jt]sx?|json)$/, "").replace(/\/index$/, "")

const relative = (spec) => spec === "." || spec === ".." || spec.startsWith("./") || spec.startsWith("../")

const resolvedText = (text, file, follow) =>
  text.replace(specifiers, (whole, word, gap, quote, spec) => {
    if (!relative(spec)) return whole
    const reached = path.posix.join(path.posix.dirname(file), spec)
    const stem = bare(reached)
    return `${word}${gap}${quote}@${follow(stem)}${reached.slice(stem.length)}${quote}`
  })

const rewrittenMoves = (git, base, gone, added, renames) => {
  const after = new Map([...renames].map(([from, to]) => [bare(from), bare(to)]))
  const follow = (target) => after.get(target) ?? target
  const read = (file) => fs.readFileSync(path.join(git.root, file), "utf8")
  const ownTexts = new Map(added.map((file) => [file, resolvedText(read(file).trim(), file, (target) => target)]))
  const pairs = new Map()
  for (const old of gone) {
    let text
    try {
      text = resolvedText(git(["show", `${base}:${old}`]), old, follow)
    } catch {
      continue
    }
    const same = added.filter((file) => ownTexts.get(file) === text)
    if (same.length === 1) pairs.set(old, same[0])
  }
  const taken = [...pairs.values()]
  return taken.length === new Set(taken).size ? pairs : new Map()
}

const movedKeys = (before, gone, first, renames) => {
  const taken = new Set()
  const firstSeconds = new Map(first)
  for (const old of gone) {
    const to = renames.get(old)
    if (to === undefined || taken.has(to) || firstSeconds.get(to) !== before[old]) return undefined
    taken.add(to)
  }
  return taken
}

export const firstUnitTimings = (root, base) => {
  const git = gitIn(root)
  const before = JSON.parse(git(["show", `${base}:${unitSecondsFile}`]))
  const after = readUnitSeconds(root)
  if (Object.entries(after).some(([file, seconds]) => Object.hasOwn(before, file) && before[file] !== seconds))
    return {}
  const first = Object.entries(after).filter(([file]) => !Object.hasOwn(before, file))
  if (first.length === 0) return {}
  const gone = Object.keys(before).filter((file) => !Object.hasOwn(after, file))
  const added = new Set(changedFiles(root, base, { only: "A" }))
  const deleted = new Set(changedFiles(root, base, { only: "D" }))
  const tests = new Set(unitTestFiles(root))
  const renames = renamedFiles(root, base)
  const targets = new Set(renames.values())
  const unpaired = first
    .map(([file]) => file)
    .filter((file) => added.has(file) && tests.has(file) && !targets.has(file))
  const rewritten = rewrittenMoves(
    git,
    base,
    gone.filter((file) => deleted.has(file) && !renames.has(file)),
    unpaired,
    renames,
  )
  const moved = movedKeys(before, gone, first, new Map([...renames, ...rewritten]))
  if (moved === undefined) return {}
  const timed = (file, seconds) => moved.has(file) || (Number.isFinite(seconds) && seconds > 0)
  return first.every(([file, seconds]) => added.has(file) && tests.has(file) && timed(file, seconds))
    ? Object.fromEntries(first)
    : {}
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
  if (process.argv.includes("--check")) {
    if (!knowsMain(root)) {
      console.error("origin/main is missing, so the timing records cannot be judged. Run git fetch origin main.")
      process.exit(1)
    }
    const base = mainBase(root)
    const paths = changedPaths(root, base)
    const first = paths.includes(unitSecondsFile) ? firstUnitTimings(root, base) : {}
    const refused = timingRefusals(paths, first)
    for (const line of refused) console.error(line)
    if (refused.length > 0) process.exit(1)
    console.log("timings: existing timings changed only on a timing-only branch")
  } else {
    console.log(downloadCiUnitSeconds(root))
    const folded = foldTimings(root)
    if (folded.length === 0)
      console.log(
        `Nothing measured yet. Unit seconds come from the newest passing merge queue run, and a whole passing local run of pnpm test:browser or pnpm test:journeys measures into ${recordFiles
          .filter((record) => record !== unitSecondsFile)
          .map(measuredName)
          .join(", ")}.`,
      )
    for (const { record, changed } of folded)
      console.log(`${record}: ${changed ? "rewritten" : "unchanged, every measure is within its drift"}`)
    if (folded.some(({ changed }) => changed))
      console.log("Commit timing updates in their own pull request. A new unit test can carry its first timing.")
  }
}
