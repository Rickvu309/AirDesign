import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { imageOf, inapplicable, judgeText, requiredFor, sheetName, variantSuffix } from "./judge-sheet.mjs"
import { packageBuild } from "./package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const verify = path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
const shots = path.join(repo, "scripts/judge-shots.mjs")
const verdictsDir = "packages/taste/files/verdicts"
const usage = `usage:
  node scripts/judge-blocks.mjs render <folder> [block ...] [--format <wide|standard>] [--variant <name>]
      draws each block in every style through the real editor and writes a judge folder:
      images/, images.json, judge.md (the rules) and manifest.json (what was judged)
  node scripts/judge-blocks.mjs record <folder> <answers.json> --vendor <vendor> --model <model>
      checks a judge's answers cover every rule in every image and writes
      packages/taste/files/verdicts/<block>/<model>.json for each block in the folder
  node scripts/judge-blocks.mjs restamp [--judged-at <commit>]
      for each verdict whose definition is not the block's drawing today, lays the block out with the code of
      the commit that wrote its answers: the same drawing takes today's definition, a changed one is listed stale.
      --judged-at names the code judged for verdicts written on commits not on origin/main, such as the
      branch tip before a rebase
  node scripts/judge-blocks.mjs drawings <checkout> [block ...] [--format <wide|standard>]
      prints each block's laid-out drawing in every style from the build in <checkout>, as restamp reads it
      --variant <name> selects a named sample`

const stop = (message) => {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

const refuseOccupied = (folder) => {
  const entry = statSync(folder, { throwIfNoEntry: false })
  if (entry && (!entry.isDirectory() || readdirSync(folder).length > 0))
    throw new Error(`Refusing to render into ${folder}: it already contains files.`)
}

export const commitFolder = async (folder, write) => {
  const partial = `${folder}.partial`
  refuseOccupied(folder)
  mkdirSync(path.dirname(partial), { recursive: true })
  mkdirSync(partial)
  try {
    const required = await write(partial)
    const missing = required.filter((file) => !existsSync(path.join(partial, file)))
    if (missing.length > 0) throw new Error(`Cannot commit ${folder}: missing ${missing.join(", ")}.`)
    refuseOccupied(folder)
    try {
      renameSync(partial, folder)
    } catch (error) {
      if (error.code === "EEXIST" || error.code === "ENOTEMPTY")
        throw new Error(`Refusing to render into ${folder}: it already contains files.`)
      throw error
    }
  } catch (error) {
    rmSync(partial, { recursive: true, force: true })
    throw error
  }
}

const verifying = (args, env = process.env) =>
  execFileSync(process.execPath, [verify, ...args], {
    cwd: repo,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })

function formatOf(formats, name) {
  const format = formats.find((format) => format.name === name)
  if (format === undefined) throw new Error(`Unknown slide format ${name}`)
  return format
}

async function render(folder, names, formatName, variant) {
  if (variant !== undefined && names.length === 0) throw new Error("Name a block when selecting a variant.")
  let rendered
  await commitFolder(folder, async (partial) => {
    const images = path.join(partial, "images")
    mkdirSync(images, { recursive: true })
    const { run } = JSON.parse(verifying(["launch"]).trim().split("\n").at(-1))
    try {
      const taste = await packageBuild(repo, "@airdesign/taste")
      const { sheetOf, sheetsOf } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
      const size = formatOf(taste.formats, formatName)
      const blocks = new Map(taste.blocks().map((block) => [block.name, block]))
      const sheets = [...new Set(names.length > 0 ? names : blocks.keys())].flatMap((name) =>
        variant === undefined ? sheetsOf(name, undefined, size) : [sheetOf(name, undefined, size, variant)],
      )
      const { format, styles } = sheets[0]
      const env = {
        ...process.env,
        JUDGE_SHOTS: JSON.stringify({
          blocks: sheets.map((sheet) => ({
            block: sheet.block,
            props: sheet.props,
            companion: sheet.companion,
            images: Object.fromEntries(styles.map((style) => [style, imageOf(sheet, style)])),
            whole: blocks.get(sheet.block)?.fills === "slide",
          })),
          format,
          styles,
          out: images,
        }),
      }
      verifying(["doctor", run])
      process.stdout.write(verifying(["journey", run, shots], env))
      const shown = Object.fromEntries(
        sheets.flatMap((sheet) => styles.map((style) => [imageOf(sheet, style), sheetName(sheet)])),
      )
      writeFileSync(path.join(partial, "images.json"), `${JSON.stringify(shown, null, 1)}\n`)
      writeFileSync(path.join(partial, "judge.md"), judgeText(sheets))
      writeFileSync(path.join(partial, "manifest.json"), `${JSON.stringify({ sheets }, null, 1)}\n`)
      rendered = { shown, sheets }
      return [
        "images",
        ...Object.keys(shown).map((image) => path.join("images", image)),
        "images.json",
        "judge.md",
        "manifest.json",
      ]
    } finally {
      verifying(["stop", run])
    }
  })
  process.stdout.write(
    `${folder}: ${String(Object.keys(rendered.shown).length)} images of ${rendered.sheets.map(sheetName).join(", ")}\n`,
  )
}

function record(folder, answersFile, { vendor, model }) {
  if (typeof vendor !== "string" || typeof model !== "string") return stop(usage)
  const { sheets } = JSON.parse(readFileSync(path.join(folder, "manifest.json"), "utf8"))
  const answers = JSON.parse(readFileSync(answersFile, "utf8"))
  const gaps = sheets.flatMap((sheet) =>
    sheet.styles.flatMap((style) => {
      const { rules } = sheet
      const image = imageOf(sheet, style)
      const given = answers?.[image] ?? {}
      const count = Object.keys(given).length
      const missing = []
      const invalid = []
      const required = []
      for (const rule of rules) {
        const { id } = rule
        const answer = given[id]
        if (!Object.hasOwn(given, id)) missing.push(id)
        else if (!["yes", "no", "n/a"].includes(answer?.answer) || typeof answer.evidence !== "string") invalid.push(id)
        else if (
          requiredFor(sheet, rule) &&
          (answer.answer === "n/a" || (answer.answer === "yes" && inapplicable(answer)))
        )
          required.push(id)
      }
      if (count === rules.length && missing.length === 0 && invalid.length === 0 && required.length === 0) return []
      const details = [`${image}: expected ${rules.length} answers, got ${count}.`]
      if (missing.length > 0) details.push(`Missing rule ids: ${missing.join(", ")}.`)
      if (invalid.length > 0) details.push(`No yes, no or n/a with evidence for rule ids: ${invalid.join(", ")}.`)
      if (required.length > 0) details.push(`Required rule ids: ${required.join(", ")}. Answer yes or no.`)
      return [details.join(" ")]
    }),
  )
  if (gaps.length > 0) return stop(`Cannot record answers:\n${gaps.join("\n")}`)
  const date = new Date().toISOString().slice(0, 10)
  for (const sheet of sheets) {
    const { block, format = "wide", variant, definition, checklist, styles, rules } = sheet
    if (format !== "wide" && format !== "standard") throw new Error(`Unknown slide format ${format}`)
    const verdict = {
      block,
      ...(format === "wide" ? {} : { format }),
      ...(variant === undefined ? {} : { variant }),
      definition,
      checklist,
      judge: { vendor, model },
      date,
      answers: Object.fromEntries(
        styles.map((style) => [
          style,
          Object.fromEntries(rules.map(({ id }) => [id, answers[imageOf(sheet, style)][id]])),
        ]),
      ),
    }
    const file = path.join(
      repo,
      "packages/taste/files/verdicts",
      block,
      `${model.replaceAll(/[^a-z0-9.-]/gi, "-")}${format === "wide" ? "" : `-${format}`}${variantSuffix(sheet)}.json`,
    )
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify(verdict, null, 2)}\n`)
    process.stdout.write(`${path.relative(repo, file)}\n`)
  }
}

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

export const judgingCommit = (file, cwd = repo) => {
  const answersAt = (commit) => JSON.stringify(fileAt(commit, file, cwd)?.answers)
  return git(["log", "--format=%H", "--", file], cwd)
    .split("\n")
    .find((commit) => commit !== "" && answersAt(commit) !== answersAt(`${commit}^`))
}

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

export const restamped = ({ verdict, filed, then, now }) =>
  then.own !== filed.definition
    ? { stale: "its definition was not the block's own when its answers were written" }
    : then.definition !== now.definition
      ? { stale: firstDifference(then.drawings, now.drawings) ?? "its drawing changed" }
      : { verdict: { ...verdict, definition: now.definition } }

async function drawings(checkout, names, formatName, variant) {
  const { digest, drawingsOf } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
  const { block, blocks, styles, formats } = await packageBuild(checkout, "@airdesign/taste")
  const doom = await packageBuild(checkout, "@airdesign/doom")
  const { sheetOf } = await packageBuild(checkout, "@airdesign/taste", "testing/index.js")
  const { sampleOf } = await packageBuild(checkout, "@airdesign/taste", "testing/samples.js").catch(() => ({
    sampleOf: () => ({}),
  }))
  const format = formatOf(formats, formatName)
  const code = { block, sampleOf, styles, format, doom }
  const drawn = (names.length === 0 ? blocks().map(({ name }) => name) : names).map((name) => {
    const each = drawingsOf(name, code, variant)
    return [
      name,
      {
        own: sheetOf(name, undefined, format, variant).definition,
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

async function restamp(judgedAt) {
  run("pnpm", ["exec", "tsc", "-b", "packages/taste"], repo)
  const { formats } = await packageBuild(repo, "@airdesign/taste")
  const { digest, drawingsOf, ownCode } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
  const today = new Map()
  const todayOf = (block, formatName = "wide", variant) => {
    const key = JSON.stringify([block, formatName, variant])
    if (!today.has(key)) {
      const drawn = drawingsOf(block, { ...ownCode, format: formatOf(formats, formatName) }, variant)
      today.set(key, { definition: digest(drawn), drawings: Object.fromEntries(drawn) })
    }
    return today.get(key)
  }
  const behind = readdirSync(path.join(repo, verdictsDir))
    .flatMap((block) =>
      readdirSync(path.join(repo, verdictsDir, block))
        .filter((file) => file.endsWith(".json"))
        .map((file) => `${verdictsDir}/${block}/${file}`),
    )
    .map((file) => ({ file, verdict: JSON.parse(readFileSync(path.join(repo, file), "utf8")) }))
    .filter(({ verdict }) => verdict.definition !== todayOf(verdict.block, verdict.format, verdict.variant).definition)
  const unfiled = behind.filter(
    ({ file, verdict }) => JSON.stringify(fileAt("HEAD", file)?.answers) !== JSON.stringify(verdict.answers),
  )
  if (unfiled.length > 0)
    return stop(
      `Commit these verdicts first, since restamp reads from git when their answers were written:\n${unfiled.map(({ file }) => file).join("\n")}`,
    )
  const byCode = new Map()
  for (const each of behind) {
    const judged = judgingCommit(each.file)
    const code = judgedAt !== undefined && !onMain(judged) ? judgedAt : judged
    const key = JSON.stringify([code, each.verdict.format ?? "wide", each.verdict.variant])
    byCode.set(key, [...(byCode.get(key) ?? []), { ...each, judged }])
  }
  const stale = []
  const scratch = path.join(
    os.tmpdir(),
    `judge-restamp-${createHash("sha256").update(repo).digest("hex").slice(0, 12)}`,
  )
  rmSync(scratch, { recursive: true, force: true })
  git(["worktree", "prune"])
  let installed
  try {
    for (const [key, jobs] of byCode) {
      const [code, format, variant] = JSON.parse(key)
      if (!existsSync(scratch)) git(["worktree", "add", "--detach", scratch, code])
      git(["checkout", "--detach", "--force", code], scratch)
      const lockfile = git(["rev-parse", `${code}:pnpm-lock.yaml`]).trim()
      if (lockfile !== installed) {
        run("pnpm", ["install", "--frozen-lockfile", "--offline", "--ignore-scripts"], scratch)
        installed = lockfile
      }
      const blocks = [...new Set(jobs.map(({ verdict }) => verdict.block))]
      for (const built of ["doom", "taste"])
        rmSync(path.join(scratch, "packages", built, "dist"), { recursive: true, force: true })
      spawnSync("pnpm", ["exec", "tsc", "-b", "packages/taste"], { cwd: scratch, stdio: "ignore" })
      let then
      try {
        then = JSON.parse(
          run(process.execPath, [
            fileURLToPath(import.meta.url),
            "drawings",
            scratch,
            ...blocks,
            "--format",
            format,
            ...(variant === null ? [] : ["--variant", variant]),
          ]),
        )
      } catch {
        then = undefined
      }
      for (const { file, verdict, judged } of jobs) {
        const result =
          then === undefined
            ? { stale: `the code at ${code.slice(0, 9)} cannot draw it` }
            : restamped({
                verdict,
                filed: fileAt(judged, file),
                then: then[verdict.block],
                now: todayOf(verdict.block, format, verdict.variant),
              })
        if (result.verdict !== undefined)
          writeFileSync(path.join(repo, file), `${JSON.stringify(result.verdict, null, 2)}\n`)
        else stale.push(`${file}, judged at ${judged.slice(0, 9)}: ${result.stale}`)
        process.stdout.write(
          `${file}: ${result.verdict === undefined ? "stale" : "restamped"} (code of ${code.slice(0, 9)})\n`,
        )
      }
    }
  } finally {
    if (existsSync(scratch)) git(["worktree", "remove", "--force", scratch])
  }
  if (stale.length > 0) stop(`Judge these again:\n${stale.join("\n")}`)
  process.stdout.write(
    `${String(behind.length)} verdicts were behind; every one now holds its block's drawing today.\n`,
  )
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, folder, ...rest] = process.argv.slice(2)
  const flag = (name) => {
    const at = rest.indexOf(`--${name}`)
    return at === -1 ? undefined : rest[at + 1]
  }
  const options = ["--format", "--variant"]
  const names = rest.filter((arg, at) => !options.includes(arg) && !options.includes(rest[at - 1]))
  const format = flag("format") ?? "wide"
  try {
    if (command === "render" && folder !== undefined) await render(path.resolve(folder), names, format, flag("variant"))
    else if (command === "record" && folder !== undefined && rest[0] !== undefined)
      record(path.resolve(folder), path.resolve(rest[0]), { vendor: flag("vendor"), model: flag("model") })
    else if (command === "restamp") await restamp(folder === "--judged-at" ? rest[0] : undefined)
    else if (command === "drawings" && folder !== undefined)
      await drawings(path.resolve(folder), names, format, flag("variant"))
    else stop(usage)
  } catch (error) {
    stop(error instanceof Error ? error.message : String(error))
  }
}
