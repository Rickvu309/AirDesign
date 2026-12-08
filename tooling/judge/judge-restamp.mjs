import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { paintedProofs, spaceChange } from "./judge-spaces.mjs"
import { packageBuild } from "../../scripts/package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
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

const judgedContent = (verdict) => verdict && [verdict.checklist, verdict.images, verdict.answers]

function judgedVerdicts(files, folder, cwd) {
  const wanted = new Set(files)
  const found = new Map()
  const history = git(["log", "--format=%x00%H", "--name-only", "--no-renames", "--", folder], cwd).split("\0")
  for (const entry of history.slice(1)) {
    const [commit, ...paths] = entry.trim().split("\n")
    for (const file of paths) {
      if (!wanted.has(file)) continue
      const verdict = fileAt(commit, file, cwd)
      if (verdict === undefined) continue
      if (JSON.stringify(judgedContent(verdict)) === JSON.stringify(judgedContent(fileAt(`${commit}^`, file, cwd))))
        continue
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

const isRetired = ({ answers = {}, images = {}, history = [] }) =>
  Object.keys(answers).length === 0 &&
  Object.keys(images).length === 0 &&
  history.some(({ retired }) => retired?.length > 0)

export function restamped({ verdict, filed, then, now, peers = [], asked }) {
  if (isRetired(verdict)) return { verdict: { ...verdict, definition: now.definition, checklist: now.checklist } }
  if (then?.own === undefined || then.own !== filed?.definition)
    return { stale: "its definition was not the block's own when its answers were written" }
  const spaces = then.definition === now.definition ? undefined : spaceChange(then, now)
  if (then.definition !== now.definition && spaces === undefined)
    return { stale: firstDifference(then.drawings, now.drawings) ?? "its drawing changed" }
  if (spaces?.stale !== undefined) return spaces
  const carry = spaces?.same === true ? { noBreakSpaces: true } : {}
  if (verdict.checklist === now.checklist) return { verdict: { ...verdict, definition: now.definition }, ...carry }
  if (then.checklist !== filed.checklist)
    return { stale: "its checklist was not the block's own when its answers were written" }
  if (asked?.(then.rules) === now.checklist)
    return { verdict: { ...verdict, definition: now.definition, checklist: now.checklist }, ...carry }
  const before = new Map(then.rules.map((rule) => [rule.id, rule]))
  const sameQuestion = ({ card, id, rule }) => {
    const prior = before.get(id)
    return prior?.rule === rule && (prior.card === card || card === now.block)
  }
  if (now.rules.length >= before.size || now.rules.some((rule) => !sameQuestion(rule)))
    return { stale: "today's checklist is not a strict subset of the judged checklist" }
  if (new Set(peers.map(({ judge }) => judge.vendor)).size < 2)
    return { stale: "the judged checklist and drawing lack verdicts from two vendors" }
  const kept = new Set(now.rules.map(({ id }) => id))
  for (const { id } of then.rules) {
    if (kept.has(id)) continue
    for (const { answers, judge } of peers)
      for (const style of then.styles) {
        if (answers[style]?.[id]?.answer === "no")
          return { stale: `${id} was answered no by ${judge.vendor} in ${style}` }
      }
  }
  return { verdict: { ...verdict, definition: now.definition, checklist: now.checklist }, ...carry }
}

const diskOf = (folder) => {
  let at = folder
  while (!existsSync(at)) at = path.dirname(at)
  return statSync(at).dev
}

const packageStorePath = () => {
  try {
    return run("pnpm", ["store", "path"], repo).trim()
  } catch {
    return undefined
  }
}

export function restampTempRoot({
  env = process.env,
  tmpdir = os.tmpdir(),
  storePath = packageStorePath(),
  deviceOf = diskOf,
} = {}) {
  if (env.TMPDIR || storePath === undefined || deviceOf(tmpdir) === deviceOf(storePath)) return tmpdir
  return path.dirname(storePath)
}

export function installScratch(scratch, storePath, execute = run) {
  const install = [
    "install",
    "--frozen-lockfile",
    "--ignore-scripts",
    ...(storePath === undefined ? [] : ["--store-dir", storePath]),
  ]
  try {
    execute("pnpm", ["install", "--frozen-lockfile", "--offline", ...install.slice(2)], scratch)
  } catch {
    execute("pnpm", install, scratch)
  }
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
  const { askedChecklist, digest, drawingsOf, ownCode, sheetOf } = await packageBuild(
    repo,
    "@airdesign/taste",
    "testing/index.js",
  )
  const all = cards()
  const { defaultVariantOf } = await packageBuild(repo, "@airdesign/taste", "testing/samples.js")
  const sheetKey = ({ block, format = "wide", variant }) =>
    JSON.stringify([block, format, variant ?? defaultVariantOf(block)])
  const sheets = new Map()
  const currentDrawings = new Map()
  const todayOf = (verdict) => {
    const key = sheetKey(verdict)
    if (!sheets.has(key)) {
      const { block, format = "wide", variant } = verdict
      sheets.set(key, sheetOf(block, all, formatOf(formats, format), variant))
    }
    return sheets.get(key)
  }
  const compareWith = (verdict, previous) => {
    const today = todayOf(verdict)
    if (previous === undefined || previous.definition === today.definition) return today
    const key = sheetKey(verdict)
    if (!currentDrawings.has(key)) {
      const format = formatOf(formats, today.format)
      currentDrawings.set(key, Object.fromEntries(drawingsOf(verdict.block, { ...ownCode, format }, verdict.variant)))
    }
    return { ...today, drawings: currentDrawings.get(key) }
  }
  const filed = readdirSync(path.join(repo, verdictsDir))
    .flatMap((block) =>
      readdirSync(path.join(repo, verdictsDir, block))
        .filter((file) => file.endsWith(".json"))
        .map((file) => `${verdictsDir}/${block}/${file}`),
    )
    .map((file) => ({ file, verdict: JSON.parse(readFileSync(path.join(repo, file), "utf8")) }))
  const { imageHash } = await packageBuild(repo, "@airdesign/taste", "testing/verdict-evidence.js")
  const unbound = filed.filter(({ verdict }) =>
    Object.keys(verdict.answers).some((style) => !imageHash(verdict.images?.[style])),
  )
  const behind = filed.filter(({ verdict }) => {
    const now = todayOf(verdict)
    return (
      !unbound.some((each) => each.verdict === verdict) &&
      (verdict.definition !== now.definition || verdict.checklist !== now.checklist)
    )
  })
  const missing = unbound.map(({ file }) => `${file}: missing rendered PNG hashes`)
  if (behind.length === 0) {
    process.stdout.write(`0 verdicts were behind, ${missing.length} unbound.\n`)
    if (missing.length > 0) throw new Error(`Judge these again:\n${missing.join("\n")}`)
    return
  }
  const changed = new Set(
    [
      git(["diff", "HEAD", "--name-only", "--no-renames", "--", verdictsDir]),
      git(["ls-files", "--others", "--", verdictsDir]),
    ].flatMap((files) => files.trim().split("\n")),
  )
  const unfiled = behind.filter(
    ({ file, verdict }) =>
      changed.has(file) && JSON.stringify(fileAt("HEAD", file)?.answers) !== JSON.stringify(verdict.answers),
  )
  if (unfiled.length > 0)
    throw new Error(
      `Commit these verdicts first, since restamp reads from git when their answers were written:\n${unfiled.map(({ file }) => file).join("\n")}`,
    )
  const needingProof = behind.filter(({ verdict }) => !isRetired(verdict))
  const changedChecklists = new Set(
    needingProof
      .filter(({ verdict }) => verdict.checklist !== todayOf(verdict).checklist)
      .map(({ verdict }) => sheetKey(verdict)),
  )
  const byCode = new Map()
  const byBase = new Map()
  const history = new Map()
  const peers = new Map()
  const exhibitKey = (verdict, then) => JSON.stringify([sheetKey(verdict), then.checklist, then.definition])
  const jobs = filed.filter(
    (job) => !isRetired(job.verdict) && (needingProof.includes(job) || changedChecklists.has(sheetKey(job.verdict))),
  )
  const judgments =
    jobs.length === 0
      ? new Map()
      : judgedVerdicts(
          jobs.map(({ file }) => file),
          verdictsDir,
          repo,
        )
  const rulesById = new Map(
    [...all].flatMap(([card, { rules }]) => rules.map(({ id, rule }) => [id, { card, id, rule }])),
  )
  const base =
    judgedAt === undefined
      ? spawnSync("git", ["merge-base", "HEAD", "origin/main"], { cwd: repo, encoding: "utf8" }).stdout?.trim()
      : undefined
  const queue = (groups, job) => {
    const key = JSON.stringify([job.code, job.verdict.format ?? "wide", job.verdict.variant])
    groups.set(key, [...(groups.get(key) ?? []), job])
  }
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
    if (base) {
      const { file, verdict } = each
      const original = fileAt(base, file)
      if (
        original?.definition === verdict.definition &&
        original.checklist === verdict.checklist &&
        verdict.checklist === todayOf(verdict).checklist &&
        original.judge?.vendor === verdict.judge.vendor &&
        JSON.stringify(original.answers) === JSON.stringify(verdict.answers)
      )
        queue(byBase, { ...each, judged: base, code: base, original })
    }
    const judgment = judgments.get(each.file)
    if (judgment === undefined) continue
    const { commit: judged, verdict: original } = judgment
    const recovered = recoveredSheet(original, todayOf(each.verdict), rulesById, digest)
    if (recovered !== undefined) {
      remember({ ...each, judged, code: judged, original }, recovered)
      continue
    }
    const code = judgedAt !== undefined && !onMain(judged) ? judgedAt : judged
    queue(byCode, { ...each, judged, code, original })
  }
  const stale = [...missing]
  const storePath = packageStorePath()
  const provePaint = paintedProofs(repo, run)
  const compared = new Map()
  const anchored = new Set()
  const temporary = mkdtempSync(path.join(restampTempRoot({ storePath }), "judge-restamp-"))
  const scratch = path.join(temporary, "checkout")
  let builtCode
  let installed
  try {
    const sorted = (groups) => [...groups].sort(([left], [right]) => left.localeCompare(right))
    const buildGroups = [
      ...sorted(byBase).map(([key, jobs]) => ({ key, jobs, fromBase: true })),
      ...sorted(byCode).map(([key, jobs]) => ({ key, jobs, fromBase: false })),
    ]
    for (const { key, jobs: queued, fromBase } of buildGroups) {
      const jobs = queued.filter(({ file }) => !anchored.has(file))
      if (jobs.length === 0) continue
      const [code, format, variant] = JSON.parse(key)
      if (code !== builtCode) {
        if (!existsSync(scratch)) git(["worktree", "add", "--detach", scratch, code])
        else git(["checkout", "--detach", "--force", code], scratch)
        const lockfile = git(["rev-parse", `${code}:pnpm-lock.yaml`]).trim()
        if (lockfile !== installed) {
          installScratch(scratch, storePath)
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
            path.join(repo, "tooling/judge/judge-blocks.mjs"),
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
      const comparisons = jobs.flatMap((job) => {
        const previous = then?.[job.verdict.block]
        if (fromBase && (previous?.own !== job.original.definition || previous.checklist !== job.original.checklist))
          return []
        return [{ ...job, filed: job.original, previous, current: compareWith(job.verdict, previous) }]
      })
      const painted = provePaint(scratch, code, variant, comparisons)
      for (const { previous, current, ...job } of comparisons) {
        remember(job, previous === undefined ? undefined : { ...previous, ...painted.previous[job.verdict.block] })
        compared.set(job.file, { ...current, ...painted.current[job.verdict.block] })
        if (fromBase) anchored.add(job.file)
      }
    }
  } finally {
    if (existsSync(scratch)) git(["worktree", "remove", "--force", scratch])
    rmSync(temporary, { recursive: true, force: true })
  }
  for (const { file, verdict } of behind) {
    if (isRetired(verdict)) {
      const { verdict: refreshed } = restamped({ verdict, now: todayOf(verdict) })
      writeFileSync(path.join(repo, file), `${JSON.stringify(refreshed, null, 2)}\n`)
      process.stdout.write(`${file}: restamped (retired verdict)\n`)
      continue
    }
    const held = history.get(file)
    if (held === undefined) {
      stale.push(`${file}: no commit records its answers`)
      continue
    }
    const { judged, code, original, sheet } = held
    const result =
      sheet === undefined
        ? { stale: `the code at ${code.slice(0, 9)} cannot draw it` }
        : restamped({
            verdict,
            filed: original,
            then: sheet,
            now: compared.get(file) ?? compareWith(verdict, sheet),
            peers: peers.get(exhibitKey(verdict, sheet)),
            asked: askedChecklist,
          })
    if (result.verdict !== undefined)
      writeFileSync(path.join(repo, file), `${JSON.stringify(result.verdict, null, 2)}\n`)
    else stale.push(`${file}, judged at ${judged.slice(0, 9)}: ${result.stale}`)
    const outcome = result.verdict === undefined ? "stale" : result.noBreakSpaces ? "restamped by D92" : "restamped"
    process.stdout.write(`${file}: ${outcome} (code of ${code.slice(0, 9)})\n`)
  }
  process.stdout.write(`${behind.length + missing.length - stale.length} verdicts restamped, ${stale.length} stale.\n`)
  if (stale.length > 0) throw new Error(`Judge these again:\n${stale.join("\n")}`)
}
