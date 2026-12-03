import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { migrateVerdicts } from "./judge-migrate.mjs"
import { pngHash, readJson, recordAnswers, renameModel, retireVerdicts, writeJson } from "./judge-record.mjs"
import { imageOf, judgeText, requested, sheetName } from "./judge-sheet.mjs"
import { drawings, formatOf, restamp } from "./judge-restamp.mjs"
import { packageBuild } from "./package-build.mjs"

export { firstDifference, judgingCommit, restamped } from "./judge-restamp.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const verify = path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
const shots = path.join(repo, "scripts/judge-shots.mjs")
const verdictsDir = "packages/taste/files/verdicts"
const usage = `usage:
  node scripts/judge-blocks.mjs render <folder> [block or block--variant ...] [--format <wide|standard>] [--variant <name>]
      draws each block in every style through the real editor and writes a judge folder:
      images/, images.json, judge.md (the rules) and manifest.json (what was judged)
  node scripts/judge-blocks.mjs migrate <output-folder> <provenance.json> <fresh-render-root>
      carries a verdict when its drawing is unchanged and each fresh PNG is within the pixel tolerance of the judged
      one, binds it to the fresh PNG with the diff, and freezes the remaining judge requests
  node scripts/judge-blocks.mjs reask <pairs.json>
      audits the current ledger and writes rejected rule-and-image pairs grouped by block
  node scripts/judge-blocks.mjs render-pairs <folder> <pairs.json> [--need <need>] [--no-build]
      draws only the requested images and freezes one judge folder per need under <folder>
  node scripts/judge-blocks.mjs record <folder> <answers.json> --vendor <vendor> --model <model> [--dry-run]
      checks a judge's answers cover every rule in every image and writes
      packages/taste/files/verdicts/<block>/<model>.json for each block in the folder
      --dry-run writes nothing and prints each refused answer with its reasons as JSON
      --fresh <render root> lets a frozen image whose drawing digest or bytes moved be recorded against the bound
      render when it is within the pixel tolerance; the binding and the diff are recorded
      once two vendors settle a pair, an invalid older answer on it moves to that file's history, logged with
      the pair, the judge, the reasons and the judges who settled it
      --decides <rule id> --reason <text> records a third judge's answers on one rule where the recorded judges
      split yes and no; the file notes decidedBy "majority", the judges and the reason, and the gate takes the majority
  node scripts/judge-blocks.mjs rename-model <block> --from <model> --to <model> --reason <text>
      gives a judge's verdicts on <block> the model id the provider reports, keeping vendor and answers;
      the change is logged in each verdict's history
  node scripts/judge-blocks.mjs retire <sheet> <judge-model> --reason <text>
      retires a judge's whole verdict file on <sheet> (a block, or block--variant, as the verdict files are named):
      its answers and image bindings move to one history entry with a retired item per style and rule, and the
      file is left current and empty, so the sheet counts no answers from that judge until it judges again
  node scripts/judge-blocks.mjs restamp [--judged-at <commit>]
      lays out each stale verdict's block with the code that wrote its answers. The same drawing takes today's
      definition, as does a change limited to new no-break spaces with identical painted line breaks across
      looks and formats. A strict subset takes today's checklist digest if judges from at least two vendors
      answered yes or n/a for every dropped rule in every image.
      The drawing must also keep its rendered PNG binding current.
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

async function inventory() {
  const { formats, blocks } = await packageBuild(repo, "@airdesign/taste")
  const { cards, sheetOf, sheetsOf } = await packageBuild(repo, "@airdesign/taste", "testing/cards.js")
  const all = cards()
  return {
    blocks: new Map(blocks().map((block) => [block.name, block])),
    sheetOf: (name, format, variant) => sheetOf(name, all, formatOf(formats, format), variant),
    sheetsOf: (name, format) => sheetsOf(name, all, formatOf(formats, format)),
  }
}

export function planBatches(pairs, { blocks, sheetOf }) {
  const batches = new Map()
  if (!Array.isArray(pairs) || pairs.length === 0) throw new Error("The pairs file asks for no answers.")
  for (const { block, format = "wide", variant, image, rule } of pairs) {
    const need = blocks.get(block)?.need
    if (!need) throw new Error(`Unknown block ${block}.`)
    const key = JSON.stringify([need, format])
    if (!batches.has(key)) batches.set(key, { need, format, sheets: new Map() })
    const { sheets } = batches.get(key)
    const sheetKey = JSON.stringify([block, variant])
    if (!sheets.has(sheetKey)) sheets.set(sheetKey, { ...sheetOf(block, format, variant), asks: {} })
    const sheet = sheets.get(sheetKey)
    const style = sheet.styles.find((style) => imageOf(sheet, style) === image)
    if (!style) throw new Error(`${image} does not belong to ${sheetName(sheet)}.`)
    const rules = (sheet.asks[style] ??= [])
    rules.push(rule)
  }
  const needs = [...batches.values()].map(({ need }) => need)
  return [...batches.values()].map(({ need, format, sheets }) => {
    for (const sheet of sheets.values()) requested(sheet, sheet.asks)
    const name = needs.filter((each) => each === need).length === 1 ? need : path.join(need, format)
    return { name, sheets: [...sheets.values()] }
  })
}

export function writeJudgeFiles(folder, sheets, conditionOf, finalFolder) {
  const judged = { repo, folder: path.resolve(finalFolder) }
  const shown = Object.fromEntries(
    sheets.flatMap((sheet) => requested(sheet, sheet.asks).map(([style]) => [imageOf(sheet, style), sheetName(sheet)])),
  )
  const imageHashes = Object.fromEntries(
    Object.keys(shown).map((image) => [image, pngHash(path.join(folder, "images", image))]),
  )
  writeJson(path.join(folder, "images.json"), shown)
  writeFileSync(path.join(folder, "judge.md"), judgeText(sheets, conditionOf, judged))
  writeJson(path.join(folder, "manifest.json"), { ...judged, sheets, imageHashes })
  return [
    "images",
    ...Object.keys(shown).map((image) => path.join("images", image)),
    "images.json",
    "judge.md",
    "manifest.json",
  ]
}

async function freeze(folder, sheets, blocks, run, conditionOf) {
  const requests = sheets.map((sheet) => ({
    sheet,
    images: Object.fromEntries(requested(sheet, sheet.asks).map(([style]) => [style, imageOf(sheet, style)])),
  }))
  const total = sheets.reduce(
    (sum, sheet) => sum + requested(sheet, sheet.asks).reduce((count, [, rules]) => count + rules.length, 0),
    0,
  )
  await commitFolder(folder, async (partial) => {
    const images = path.join(partial, "images")
    mkdirSync(images, { recursive: true })
    const env = {
      ...process.env,
      JUDGE_SHOTS: JSON.stringify({
        blocks: requests.map(({ sheet, images }) => ({
          block: sheet.block,
          props: sheet.props,
          companion: sheet.companion,
          images,
          whole: blocks.get(sheet.block)?.fills === "slide",
        })),
        format: sheets[0].format,
        styles: [...new Set(requests.flatMap(({ images }) => Object.keys(images)))],
        out: images,
      }),
    }
    verifying(["doctor", run])
    process.stdout.write(verifying(["journey", run, shots], env))
    return writeJudgeFiles(partial, sheets, conditionOf, folder)
  })
  process.stdout.write(
    `${folder}: ${total} answers, ${requests.reduce((total, { images }) => total + Object.keys(images).length, 0)} images.\n`,
  )
}

async function render({ folder, names, format, variant, pairsFile, need, noBuild }) {
  if (variant !== undefined && names.length === 0) throw new Error("Name a block when selecting a variant.")
  if (pairsFile === undefined) refuseOccupied(folder)
  const { run } = JSON.parse(
    verifying(noBuild ? ["launch", "--no-build"] : ["launch"])
      .trim()
      .split("\n")
      .at(-1),
  )
  try {
    const catalog = await inventory()
    const { conditionOf } = await packageBuild(repo, "@airdesign/taste", "testing/verdict-evidence.js")
    const { blocks, sheetOf, sheetsOf } = catalog
    if (pairsFile) {
      const file = readJson(pairsFile)
      const pairs = Array.isArray(file) ? file : file.blocks.flatMap(({ pairs }) => pairs)
      const batches = planBatches(pairs, catalog).filter(
        ({ name }) => need === undefined || name.split(path.sep)[0] === need,
      )
      if (batches.length === 0) throw new Error(`No requested pairs for need ${need}.`)
      for (const { name, sheets } of batches) await freeze(path.join(folder, name), sheets, blocks, run, conditionOf)
    } else {
      const sheets = sheetsFor({
        selectors: names,
        names: [...blocks.keys()],
        variant,
        sheetOf: (name, selected) => sheetOf(name, format, selected),
        sheetsOf: (name) => sheetsOf(name, format),
      })
      await freeze(folder, sheets, blocks, run, conditionOf)
    }
  } finally {
    verifying(["stop", run])
  }
}

async function reask(file) {
  const { blocks, sheetsOf } = await inventory()
  const { answerCounts, auditSheet, verdictsOf } = await packageBuild(repo, "@airdesign/taste", "testing/verdicts.js")
  const counted = () => ({
    entries: 0,
    rejected: 0,
    filedAnswers: answerCounts(),
    currentAnswers: answerCounts(),
    reasons: {},
  })
  const result = { ...counted(), blocks: [] }
  for (const { name: block, need } of blocks.values()) {
    const entry = { block, need, ...counted(), pairs: [] }
    const filed = verdictsOf(block)
    const formats = new Set(["wide", ...filed.map(({ verdict }) => verdict.format ?? "wide")])
    for (const format of formats)
      for (const sheet of sheetsOf(block, format)) {
        if (format !== "wide" && sheet.variant !== undefined && !sheet.defaultSample) continue
        for (const { style, rule, counts, currentCounts, reasons } of auditSheet(sheet, filed).pairs) {
          for (const summary of [result, entry]) {
            summary.entries++
            for (const answer of Object.keys(counts)) {
              summary.filedAnswers[answer] += counts[answer]
              summary.currentAnswers[answer] += currentCounts[answer]
            }
            if (reasons.length) summary.rejected++
            for (const reason of reasons) summary.reasons[reason] = (summary.reasons[reason] ?? 0) + 1
          }
          if (reasons.length)
            entry.pairs.push({
              block,
              format,
              ...(sheet.variant === undefined ? {} : { variant: sheet.variant }),
              image: imageOf(sheet, style),
              rule,
              reasons,
            })
        }
      }
    result.blocks.push(entry)
  }
  mkdirSync(path.dirname(file), { recursive: true })
  writeJson(file, result)
  process.stdout.write(`${file}: ${result.rejected} of ${result.entries} rule-and-image pairs need judging.\n`)
}

async function migrate(out, provenanceFile, freshRoot) {
  const catalog = await inventory()
  const { digest } = await packageBuild(repo, "@airdesign/taste", "testing/cards.js")
  const { auditSheet, verdictsOf } = await packageBuild(repo, "@airdesign/taste", "testing/verdicts.js")
  const { conditionOf, pixelTolerance } = await packageBuild(repo, "@airdesign/taste", "testing/verdict-evidence.js")
  await migrateVerdicts({
    provenanceFile,
    freshRoot,
    out,
    catalog,
    verdictsDir: path.join(repo, verdictsDir),
    verdictsOf,
    digest,
    tolerance: pixelTolerance,
    auditSheet,
    conditionOf,
    commitFolder,
    planBatches,
    writeJudgeFiles,
  })
}

async function currentSheets() {
  const { sheetOf } = await inventory()
  return ({ block, format, variant }) => {
    try {
      return sheetOf(block, format, variant)
    } catch {
      return undefined
    }
  }
}

async function record(folder, answersFile, { vendor, model, dryRun, decides, freshRoot }) {
  const { sheetOf } = await inventory()
  const { answerIssues, pixelTolerance, templatedEvidence } = await packageBuild(
    repo,
    "@airdesign/taste",
    "testing/verdict-evidence.js",
  )
  const { acceptsFrozenChecklist } = await packageBuild(repo, "@airdesign/taste", "testing/cards.js")
  const { retireSettled } = await packageBuild(repo, "@airdesign/taste", "testing/verdicts.js")
  const result = recordAnswers({
    folder,
    answersFile,
    vendor,
    model,
    answerIssues,
    acceptsFrozen: acceptsFrozenChecklist,
    dryRun,
    decides,
    retireSettled,
    templatedEvidence,
    freshRoot,
    tolerance: pixelTolerance,
    verdictsDir: path.join(repo, verdictsDir),
    currentSheet: ({ block, format = "wide", variant }) => sheetOf(block, format, variant),
  })
  if (dryRun) {
    const { asked, faults, retired, problems, skipped } = result
    const reasons = Object.groupBy(
      faults.flatMap(({ issues }) => issues),
      (issue) => issue,
    )
    const counts = Object.fromEntries(Object.entries(reasons).map(([reason, list]) => [reason, list.length]))
    process.stdout.write(
      `${JSON.stringify({ asked, passed: asked - faults.length, refused: faults.length, reasons: counts, faults, retired, skipped, problems: problems.filter((problem) => !faults.some(({ image, rule }) => problem.startsWith(`${image}: ${rule}:`))) })}\n`,
    )
    return
  }
  const retirements = result.retired.map(
    ({ file, judge, style, rule, reasons, settledBy }) =>
      `retired ${file} ${style} ${rule} from ${judge} (${reasons.join(", ")}); settled by ${settledBy.join(", ")}`,
  )
  const skips = result.skipped.map(({ image, rule, why }) => `skipped ${image} ${rule}: ${why}`)
  process.stdout.write(
    `${[...result.files.map((file) => path.relative(repo, file)), ...retirements, ...skips].join("\n")}\n`,
  )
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
    if (command === "render" && folder !== undefined)
      await render({ folder: path.resolve(folder), names, format, variant: flag("variant") })
    else if (command === "record" && folder !== undefined && rest[0] !== undefined)
      await record(path.resolve(folder), path.resolve(rest[0]), {
        vendor: flag("vendor"),
        model: flag("model"),
        dryRun: rest.includes("--dry-run"),
        decides: flag("decides") === undefined ? undefined : { rule: flag("decides"), reason: flag("reason") },
        freshRoot: flag("fresh") === undefined ? undefined : path.resolve(flag("fresh")),
      })
    else if (command === "migrate" && folder !== undefined && rest.length === 2)
      await migrate(path.resolve(folder), path.resolve(rest[0]), path.resolve(rest[1]))
    else if (command === "reask" && folder !== undefined) await reask(path.resolve(folder))
    else if (command === "render-pairs" && folder !== undefined && rest[0] !== undefined)
      await render({
        folder: path.resolve(folder),
        names: [],
        format,
        pairsFile: path.resolve(rest[0]),
        need: flag("need"),
        noBuild: rest.includes("--no-build"),
      })
    else if (command === "rename-model" && folder !== undefined)
      for (const { from, to } of renameModel({
        verdictsDir: path.join(repo, verdictsDir),
        block: folder,
        from: flag("from"),
        to: flag("to"),
        reason: flag("reason"),
      }))
        process.stdout.write(`${from} -> ${to}\n`)
    else if (command === "retire" && folder !== undefined && rest[0] !== undefined)
      for (const { file, answers } of retireVerdicts({
        verdictsDir: path.join(repo, verdictsDir),
        sheet: folder,
        model: rest[0],
        reason: flag("reason"),
        currentSheet: await currentSheets(),
      }))
        process.stdout.write(`retired ${file}: ${answers} answers\n`)
    else if (command === "restamp") await restamp(folder === "--judged-at" ? rest[0] : undefined)
    else if (command === "drawings" && folder !== undefined)
      await drawings(path.resolve(folder), names, format, flag("variant"), withChecklist)
    else stop(usage)
  } catch (error) {
    stop(error instanceof Error ? error.message : String(error))
  }
}
