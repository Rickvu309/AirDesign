import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { packageBuild } from "./package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const verdictsDir = "packages/taste/files/verdicts"

const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, encoding: "utf8", maxBuffer: 2 ** 30, stdio: ["ignore", "pipe", "pipe"] })
const git = (args, cwd = repo) => run("git", args, cwd)

const fileAt = (commit, file, cwd) => {
  try {
    return JSON.parse(git(["show", `${commit}:${file}`], cwd))
  } catch {
    return undefined
  }
}

function judgedVerdicts(files, folder, cwd) {
  const wanted = new Set(files)
  const found = new Map()
  const history = git(["log", "--format=%x00%H", "--name-only", "--", folder], cwd).split("\0")
  for (const entry of history.slice(1)) {
    const [commit, ...paths] = entry.trim().split("\n")
    for (const file of paths) {
      if (!wanted.has(file)) continue
      const verdict = fileAt(commit, file, cwd)
      if (verdict === undefined) continue
      if (JSON.stringify(verdict.answers) === JSON.stringify(fileAt(`${commit}^`, file, cwd)?.answers)) continue
      wanted.delete(file)
      found.set(file, { commit, verdict })
    }
    if (wanted.size === 0) break
  }
  return found
}

export const judgingCommit = (file, cwd = repo) => judgedVerdicts([file], file, cwd).get(file)?.commit

const shortly = (value) => {
  const text = JSON.stringify(value) ?? "nothing"
  return text.length > 80 ? `${text.slice(0, 77)}...` : text
}

export const firstDifference = (then, now, at = []) => {
  if (JSON.stringify(then) === JSON.stringify(now)) return undefined
  if (typeof then !== "object" || typeof now !== "object" || then === null || now === null)
    return `${at.join(".")} was ${shortly(then)}, now ${shortly(now)}`
  for (const key of new Set([...Object.keys(then), ...Object.keys(now)])) {
    const found = firstDifference(then[key], now[key], [...at, key])
    if (found !== undefined) return found
  }
  return undefined
}

export function restamped({ verdict, filed, then, now, peers = [] }) {
  if (then?.own === undefined || then.own !== filed?.definition)
    return { stale: "its definition was not the block's own when its answers were written" }
  if (then.definition !== now.definition)
    return { stale: firstDifference(then.drawings, now.drawings) ?? "its drawing changed" }
  if (verdict.checklist === now.checklist) return { verdict: { ...verdict, definition: now.definition } }
  if (then.checklist !== filed.checklist)
    return { stale: "its checklist was not the block's own when its answers were written" }
  const before = new Map(then.rules.map((rule) => [rule.id, rule]))
  if (
    now.rules.length >= before.size ||
    now.rules.some(({ card, id, rule }) => before.get(id)?.card !== card || before.get(id)?.rule !== rule)
  )
    return { stale: "today's checklist is not a strict subset of the judged checklist" }
  if (new Set(peers.map(({ judge }) => judge.vendor)).size < 2)
    return { stale: "the judged checklist and drawing lack verdicts from two vendors" }
  const kept = new Set(now.rules.map(({ id }) => id))
  for (const { id } of then.rules) {
    if (kept.has(id)) continue
    for (const { answers, judge } of peers)
      for (const style of then.styles) {
        const answer = answers[style]?.[id]?.answer
        if (answer === "no") return { stale: `${id} was answered no by ${judge.vendor} in ${style}` }
        if (answer !== "yes" && answer !== "n/a")
          return { stale: `${id} has no recorded answer from ${judge.vendor} in ${style}` }
      }
  }
  return { verdict: { ...verdict, definition: now.definition, checklist: now.checklist } }
}

export function formatOf(formats, name) {
  const format = formats.find((format) => format.name === name)
  if (format === undefined) throw new Error(`Unknown slide format ${name}`)
  return format
}

export async function drawings(checkout, names, formatName, variant, withChecklist) {
  const { digest, drawingsOf } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
  const { block, blocks, styles, formats } = await packageBuild(checkout, "@airdesign/taste")
  const doom = await packageBuild(checkout, "@airdesign/doom")
  const { cards } = await packageBuild(checkout, "@airdesign/taste", "testing/cards.js")
  const { sheetOf } = await packageBuild(checkout, "@airdesign/taste", "testing/index.js")
  const all = cards()
  const { sampleOf } = await packageBuild(checkout, "@airdesign/taste", "testing/samples.js").catch(() => ({
    sampleOf: () => ({}),
  }))
  const format = formatOf(formats, formatName)
  const code = { block, sampleOf, styles, format, doom }
  const drawn = (names.length === 0 ? blocks().map(({ name }) => name) : names).map((name) => {
    const each = drawingsOf(name, code, variant)
    const { definition: own, checklist, styles, rules } = sheetOf(name, all, format, variant)
    return [
      name,
      {
        own,
        ...(withChecklist ? { checklist, styles, rules } : {}),
        definition: digest(each),
        drawings: Object.fromEntries(each),
      },
    ]
  })
  process.stdout.write(JSON.stringify(Object.fromEntries(drawn)))
}

const onMain = (commit) => {
  try {
    git(["merge-base", "--is-ancestor", commit, "origin/main"])
    return true
  } catch {
    return false
  }
}

function recoveredSheet(verdict, today, rulesById, digest) {
  if (verdict.definition !== today.definition) return undefined
  const rules = Object.keys(verdict.answers[today.styles[0]] ?? {}).map((id) => rulesById.get(id))
  if (rules.includes(undefined) || digest(rules) !== verdict.checklist) return undefined
  return { ...today, own: verdict.definition, checklist: verdict.checklist, rules }
}

export async function restamp(judgedAt) {
  run("pnpm", ["exec", "tsc", "-b", "packages/taste"], repo)
  const { formats } = await packageBuild(repo, "@airdesign/taste")
  const { cards } = await packageBuild(repo, "@airdesign/taste", "testing/cards.js")
  const { digest, drawingsOf, ownCode, sheetOf } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
  const all = cards()
  const { defaultVariantOf } = await packageBuild(repo, "@airdesign/taste", "testing/samples.js")
  const sheetKey = ({ block, format = "wide", variant }) =>
    JSON.stringify([block, format, variant ?? defaultVariantOf(block)])
  const sheets = new Map()
  const todayOf = (verdict) => {
    const key = sheetKey(verdict)
    if (!sheets.has(key)) {
      const { block, format = "wide", variant } = verdict
      sheets.set(key, sheetOf(block, all, formatOf(formats, format), variant))
    }
    return sheets.get(key)
  }
  const filed = readdirSync(path.join(repo, verdictsDir))
    .flatMap((block) =>
      readdirSync(path.join(repo, verdictsDir, block))
        .filter((file) => file.endsWith(".json"))
        .map((file) => `${verdictsDir}/${block}/${file}`),
    )
    .map((file) => ({ file, verdict: JSON.parse(readFileSync(path.join(repo, file), "utf8")) }))
  const behind = filed.filter(({ verdict }) => {
    const now = todayOf(verdict)
    return verdict.definition !== now.definition || verdict.checklist !== now.checklist
  })
  if (behind.length === 0) {
    process.stdout.write("0 verdicts were behind.\n")
    return
  }
  const changed = new Set(
    [git(["diff", "HEAD", "--name-only", "--", verdictsDir]), git(["ls-files", "--others", "--", verdictsDir])].flatMap(
      (files) => files.trim().split("\n"),
    ),
  )
  const unfiled = behind.filter(
    ({ file, verdict }) =>
      changed.has(file) && JSON.stringify(fileAt("HEAD", file)?.answers) !== JSON.stringify(verdict.answers),
  )
  if (unfiled.length > 0)
    throw new Error(
      `Commit these verdicts first, since restamp reads from git when their answers were written:\n${unfiled.map(({ file }) => file).join("\n")}`,
    )
  const changedChecklists = new Set(
    behind
      .filter(({ verdict }) => verdict.checklist !== todayOf(verdict).checklist)
      .map(({ verdict }) => sheetKey(verdict)),
  )
  const byCode = new Map()
  const history = new Map()
  const peers = new Map()
  const exhibitKey = (verdict, then) => JSON.stringify([sheetKey(verdict), then.checklist, then.definition])
  const jobs = filed.filter((job) => behind.includes(job) || changedChecklists.has(sheetKey(job.verdict)))
  const judgments = judgedVerdicts(
    jobs.map(({ file }) => file),
    verdictsDir,
    repo,
  )
  const rulesById = new Map(
    [...all].flatMap(([card, { rules }]) => rules.map(({ id, rule }) => [id, { card, id, rule }])),
  )
  const remember = ({ file, verdict, judged, code, original }, sheet) => {
    history.set(file, { judged, code, original, sheet })
    if (
      sheet !== undefined &&
      original.definition === sheet.own &&
      original.checklist === sheet.checklist &&
      original.judge?.vendor === verdict.judge.vendor &&
      JSON.stringify(original.answers) === JSON.stringify(verdict.answers)
    ) {
      const key = exhibitKey(verdict, sheet)
      peers.set(key, [...(peers.get(key) ?? []), original])
    }
  }
  for (const each of jobs) {
    const judgment = judgments.get(each.file)
    if (judgment === undefined) continue
    const { commit: judged, verdict: original } = judgment
    const recovered = recoveredSheet(original, todayOf(each.verdict), rulesById, digest)
    if (recovered !== undefined) {
      remember({ ...each, judged, code: judged, original }, recovered)
      continue
    }
    const code = judgedAt !== undefined && !onMain(judged) ? judgedAt : judged
    const key = JSON.stringify([code, each.verdict.format ?? "wide", each.verdict.variant])
    byCode.set(key, [...(byCode.get(key) ?? []), { ...each, judged, code, original }])
  }
  const stale = []
  const temporary = mkdtempSync(path.join(os.tmpdir(), "judge-restamp-"))
  const scratch = path.join(temporary, "checkout")
  let builtCode
  let installed
  try {
    const buildGroups = [...byCode].sort(([left], [right]) => left.localeCompare(right))
    for (const [key, jobs] of buildGroups) {
      const [code, format, variant] = JSON.parse(key)
      if (code !== builtCode) {
        if (!existsSync(scratch)) git(["worktree", "add", "--detach", scratch, code])
        else git(["checkout", "--detach", "--force", code], scratch)
        const lockfile = git(["rev-parse", `${code}:pnpm-lock.yaml`]).trim()
        if (lockfile !== installed) {
          run("pnpm", ["install", "--frozen-lockfile", "--offline", "--ignore-scripts"], scratch)
          installed = lockfile
        }
        for (const built of ["doom", "taste"])
          rmSync(path.join(scratch, "packages", built, "dist"), { recursive: true, force: true })
        spawnSync("pnpm", ["exec", "tsc", "-b", "packages/taste"], { cwd: scratch, stdio: "ignore" })
        builtCode = code
      }
      const blocks = [...new Set(jobs.map(({ verdict }) => verdict.block))]
      let then
      try {
        then = JSON.parse(
          run(process.execPath, [
            path.join(repo, "scripts/judge-blocks.mjs"),
            "drawings",
            scratch,
            ...blocks,
            "--format",
            format,
            "--with-checklist",
            ...(variant === null ? [] : ["--variant", variant]),
          ]),
        )
      } catch {
        then = undefined
      }
      for (const job of jobs) remember(job, then?.[job.verdict.block])
    }
  } finally {
    if (existsSync(scratch)) git(["worktree", "remove", "--force", scratch])
    rmSync(temporary, { recursive: true, force: true })
  }
  for (const { file, verdict } of behind) {
    const held = history.get(file)
    if (held === undefined) {
      stale.push(`${file}: no commit records its answers`)
      continue
    }
    const { judged, code, original, sheet } = held
    const today = todayOf(verdict)
    const format = formatOf(formats, today.format)
    const result =
      sheet === undefined
        ? { stale: `the code at ${code.slice(0, 9)} cannot draw it` }
        : restamped({
            verdict,
            filed: original,
            then: sheet,
            now:
              sheet.definition === today.definition
                ? today
                : {
                    ...today,
                    drawings: Object.fromEntries(drawingsOf(verdict.block, { ...ownCode, format }, verdict.variant)),
                  },
            peers: peers.get(exhibitKey(verdict, sheet)),
          })
    if (result.verdict !== undefined)
      writeFileSync(path.join(repo, file), `${JSON.stringify(result.verdict, null, 2)}\n`)
    else stale.push(`${file}, judged at ${judged.slice(0, 9)}: ${result.stale}`)
    process.stdout.write(
      `${file}: ${result.verdict === undefined ? "stale" : "restamped"} (code of ${code.slice(0, 9)})\n`,
    )
  }
  process.stdout.write(`${behind.length - stale.length} verdicts restamped, ${stale.length} stale.\n`)
  if (stale.length > 0) throw new Error(`Judge these again:\n${stale.join("\n")}`)
}
