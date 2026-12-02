import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { packageBuild } from "./package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const verify = path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
const shots = path.join(repo, "scripts/judge-shots.mjs")
const verdictsDir = "packages/taste/files/verdicts"
const usage = `usage:
  node scripts/judge-blocks.mjs render <folder> [block ...] [--format <wide|standard>]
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
      prints each block's laid-out drawing in every style from the build in <checkout>, as restamp reads it`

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

const imageOf = (block, style) => `${block}-${style}.png`

const verifying = (args, env = process.env) =>
  execFileSync(process.execPath, [verify, ...args], {
    cwd: repo,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })

export const judgeText = (sheets) => `If any file named below is missing, stop and report it; do not answer.

# Block judge

${sheets
  .map(
    ({ block, rules, styles }) =>
      `- **${block}**: Answer all ${rules.length} ${rules.length === 1 ? "rule" : "rules"} for each of its ${styles.length} ${styles.length === 1 ? "image" : "images"}: ${rules.length} x ${styles.length} answers.`,
  )
  .join("\n")}

**Folder total: ${sheets.reduce((total, { rules, styles }) => total + rules.length * styles.length, 0)} answers.**

You check slide images against yes-or-no rules. This folder holds:

- \`images/\`, each a ${sheets[0].format === "standard" ? "1440" : "1920"} by 1080 slide that shows one block in one style, named \`<block>-<style>.png\`;
- \`images.json\`, which names the block each image shows.
${sheets.some(({ companion }) => companion !== undefined) ? `\nSome slides also show content above the block, such as a chart above a callout box, because the block qualifies it. Judge only the block \`images.json\` names, and use the content above only for rules about where the block sits.\n` : ""}
Read only this file, \`images.json\` and the images.

View every image yourself and write every answer and its evidence yourself: no script may produce answers or templated evidence.

## What to do

1. Look at one image at a time and judge it on its own. Any image may break no rule, one rule or several.
2. Take the block from \`images.json\`. Answer every rule listed for that block below, and no other rule.
3. Answer "yes" when the image follows the rule and "no" when it breaks it. Judge only what you can see. When a rule cannot apply to this image, for example it asks about bars and the block has none, answer "yes".
4. For each answer, write one line of evidence: what in the image made you answer that way.
5. Answer every rule for every image. Do not skip one and do not answer "unsure".

${sheets
  .map(
    ({ block, rules }) =>
      `## Rules for ${block}\n\n| Rule id | Question |\n|---|---|\n${rules.map(({ id, rule }) => `| \`${id}\` | ${rule} |`).join("\n")}`,
  )
  .join("\n\n")}

## Output

Write one JSON object, keyed by image and then by rule id, to the file you were asked for:

\`\`\`json
{ "${imageOf(sheets[0].block, sheets[0].styles[0])}": { "${sheets[0].rules[0].id}": { "answer": "yes", "evidence": "one line of what you saw" } } }
\`\`\`

Every answer is exactly \`"yes"\` or \`"no"\`, lower case.
`

function formatOf(formats, name) {
  const format = formats.find((format) => format.name === name)
  if (format === undefined) throw new Error(`Unknown slide format ${name}`)
  return format
}

async function render(folder, names, formatName) {
  let rendered
  await commitFolder(folder, async (partial) => {
    const images = path.join(partial, "images")
    mkdirSync(images, { recursive: true })
    const { run } = JSON.parse(verifying(["launch"]).trim().split("\n").at(-1))
    try {
      const taste = await packageBuild(repo, "@airdesign/taste")
      const { sheetOf } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
      const size = formatOf(taste.formats, formatName)
      const sheets = (names.length > 0 ? names : taste.blocks().map(({ name }) => name)).map((name) =>
        sheetOf(name, undefined, size),
      )
      const { format, styles } = sheets[0]
      const env = {
        ...process.env,
        JUDGE_SHOTS: JSON.stringify({
          blocks: sheets.map(({ block, props, companion }) => ({
            block,
            props,
            companion,
            whole: taste.blocks().find(({ name }) => name === block)?.fills === "slide",
          })),
          format,
          styles,
          out: images,
        }),
      }
      process.stdout.write(verifying(["journey", run, shots], env))
      const shown = Object.fromEntries(
        sheets.flatMap(({ block }) => styles.map((style) => [imageOf(block, style), block])),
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
    `${folder}: ${String(Object.keys(rendered.shown).length)} images of ${rendered.sheets.map(({ block }) => block).join(", ")}\n`,
  )
}

function record(folder, answersFile, { vendor, model }) {
  if (typeof vendor !== "string" || typeof model !== "string") return stop(usage)
  const { sheets } = JSON.parse(readFileSync(path.join(folder, "manifest.json"), "utf8"))
  const answers = JSON.parse(readFileSync(answersFile, "utf8"))
  const gaps = sheets.flatMap(({ block, styles, rules }) =>
    styles.flatMap((style) => {
      const image = imageOf(block, style)
      const given = answers?.[image] ?? {}
      const count = Object.keys(given).length
      const missing = []
      const invalid = []
      for (const { id } of rules) {
        const answer = given[id]
        if (!Object.hasOwn(given, id)) missing.push(id)
        else if ((answer?.answer !== "yes" && answer?.answer !== "no") || typeof answer.evidence !== "string")
          invalid.push(id)
      }
      if (count === rules.length && missing.length === 0 && invalid.length === 0) return []
      const details = [`${image}: expected ${rules.length} answers, got ${count}.`]
      if (missing.length > 0) details.push(`Missing rule ids: ${missing.join(", ")}.`)
      if (invalid.length > 0) details.push(`No yes or no with evidence for rule ids: ${invalid.join(", ")}.`)
      return [details.join(" ")]
    }),
  )
  if (gaps.length > 0) return stop(`Cannot record answers:\n${gaps.join("\n")}`)
  const date = new Date().toISOString().slice(0, 10)
  for (const { block, format = "wide", definition, checklist, styles, rules } of sheets) {
    if (format !== "wide" && format !== "standard") throw new Error(`Unknown slide format ${format}`)
    const verdict = {
      block,
      ...(format === "wide" ? {} : { format }),
      definition,
      checklist,
      judge: { vendor, model },
      date,
      answers: Object.fromEntries(
        styles.map((style) => [
          style,
          Object.fromEntries(rules.map(({ id }) => [id, answers[imageOf(block, style)][id]])),
        ]),
      ),
    }
    const file = path.join(
      repo,
      "packages/taste/files/verdicts",
      block,
      `${model.replaceAll(/[^a-z0-9.-]/gi, "-")}${format === "wide" ? "" : `-${format}`}.json`,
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

async function drawings(checkout, names, formatName) {
  const { digest, drawingsOf } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
  const { block, styles, formats } = await packageBuild(checkout, "@airdesign/taste")
  const doom = await packageBuild(checkout, "@airdesign/doom")
  const { sheetOf } = await packageBuild(checkout, "@airdesign/taste", "testing/index.js")
  const { sampleOf } = await packageBuild(checkout, "@airdesign/taste", "testing/samples.js").catch(() => ({
    sampleOf: () => ({}),
  }))
  const format = formatOf(formats, formatName)
  const code = { block, sampleOf, styles, format, doom }
  const drawn = names.map((name) => {
    const each = drawingsOf(name, code)
    return [
      name,
      {
        own: sheetOf(name, undefined, format).definition,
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
  const todayOf = (block, formatName = "wide") => {
    const key = `${block}/${formatName}`
    if (!today.has(key)) {
      const drawn = drawingsOf(block, { ...ownCode, format: formatOf(formats, formatName) })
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
    .filter(({ verdict }) => verdict.definition !== todayOf(verdict.block, verdict.format).definition)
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
    const key = `${code}/${each.verdict.format ?? "wide"}`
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
      const [code, format] = key.split("/")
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
          run(process.execPath, [fileURLToPath(import.meta.url), "drawings", scratch, ...blocks, "--format", format]),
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
                now: todayOf(verdict.block, format),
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
  const formatAt = rest.indexOf("--format")
  const names = rest.filter((_, at) => formatAt === -1 || (at !== formatAt && at !== formatAt + 1))
  const format = flag("format") ?? "wide"
  try {
    if (command === "render" && folder !== undefined) await render(path.resolve(folder), names, format)
    else if (command === "record" && folder !== undefined && rest[0] !== undefined)
      record(path.resolve(folder), path.resolve(rest[0]), { vendor: flag("vendor"), model: flag("model") })
    else if (command === "restamp") await restamp(folder === "--judged-at" ? rest[0] : undefined)
    else if (command === "drawings" && folder !== undefined) await drawings(path.resolve(folder), names, format)
    else stop(usage)
  } catch (error) {
    stop(error instanceof Error ? error.message : String(error))
  }
}
