import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { imageOf, inapplicable, judgeText, requiredFor, sheetName, variantSuffix } from "./judge-sheet.mjs"
import { drawings, formatOf, restamp } from "./judge-restamp.mjs"
import { packageBuild } from "./package-build.mjs"

export { firstDifference, judgingCommit, restamped } from "./judge-restamp.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const verify = path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
const shots = path.join(repo, "scripts/judge-shots.mjs")
const usage = `usage:
  node scripts/judge-blocks.mjs render <folder> [block or block--variant ...] [--format <wide|standard>] [--variant <name>]
      draws each block in every style through the real editor and writes a judge folder:
      images/, images.json, judge.md (the rules) and manifest.json (what was judged)
  node scripts/judge-blocks.mjs record <folder> <answers.json> --vendor <vendor> --model <model>
      checks a judge's answers cover every rule in every image and writes
      packages/taste/files/verdicts/<block>/<model>.json for each block in the folder
  node scripts/judge-blocks.mjs restamp [--judged-at <commit>]
      lays out each stale verdict's block with the code that wrote its answers. The same drawing takes today's
      definition, as does a change limited to new no-break spaces with identical painted line breaks across
      looks and formats. A strict subset takes today's checklist digest if judges from at least two vendors
      answered yes or n/a for every dropped rule in every image.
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

export function sheetsFor({ selectors, names, variant, sheetOf, sheetsOf }) {
  const sheets = new Map()
  for (const selector of selectors.length > 0 ? selectors : names) {
    const separator = selector.indexOf("--")
    const name = separator < 0 ? selector : selector.slice(0, separator)
    const selected = separator < 0 ? variant : selector.slice(separator + 2)
    if (separator >= 0 && variant !== undefined) throw new Error("Use either block--variant or --variant.")
    for (const sheet of selected === undefined ? sheetsOf(name) : [sheetOf(name, selected)])
      sheets.set(sheetName(sheet), sheet)
  }
  return [...sheets.values()]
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
      const sheets = sheetsFor({
        selectors: names,
        names: [...blocks.keys()],
        variant,
        sheetOf: (name, selected) => sheetOf(name, undefined, size, selected),
        sheetsOf: (name) => sheetsOf(name, undefined, size),
      })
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, folder, ...rest] = process.argv.slice(2)
  const flag = (name) => {
    const at = rest.indexOf(`--${name}`)
    return at === -1 ? undefined : rest[at + 1]
  }
  const options = ["--format", "--variant"]
  const withChecklist = rest.includes("--with-checklist")
  const names = rest.filter(
    (arg, at) => arg !== "--with-checklist" && !options.includes(arg) && !options.includes(rest[at - 1]),
  )
  const format = flag("format") ?? "wide"
  try {
    if (command === "render" && folder !== undefined) await render(path.resolve(folder), names, format, flag("variant"))
    else if (command === "record" && folder !== undefined && rest[0] !== undefined)
      record(path.resolve(folder), path.resolve(rest[0]), { vendor: flag("vendor"), model: flag("model") })
    else if (command === "restamp") await restamp(folder === "--judged-at" ? rest[0] : undefined)
    else if (command === "drawings" && folder !== undefined)
      await drawings(path.resolve(folder), names, format, flag("variant"), withChecklist)
    else stop(usage)
  } catch (error) {
    stop(error instanceof Error ? error.message : String(error))
  }
}
