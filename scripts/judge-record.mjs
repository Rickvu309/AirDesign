import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

import { pixelDeltas, summarizeDeltas } from "./judge-pixels.mjs"
import { imageOf, requested, sheetName, variantSuffix } from "./judge-sheet.mjs"

export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"))
export const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
export const pngHash = (file) => `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`

export function replaceJson(file, value) {
  const partial = `${file}.${process.pid}.partial`
  try {
    writeJson(partial, value)
    renameSync(partial, file)
  } finally {
    rmSync(partial, { force: true })
  }
}

function combined({ previous, answers, images, sheet, judge, date }) {
  const { block, format, variant, definition, checklist, styles, rules } = sheet
  const currentRules = new Set(rules.map(({ id }) => id))
  const sameChecklist = previous !== undefined && previous.definition === definition && previous.checklist === checklist
  const kept = {}
  const old = {}
  for (const [style, entries] of Object.entries(previous?.answers ?? {})) {
    const sameImage =
      sameChecklist &&
      styles.includes(style) &&
      previous.images?.[style] &&
      (images[style] === undefined || previous.images[style] === images[style])
    for (const [id, answer] of Object.entries(entries)) {
      const replacement = answers[style]?.[id]
      const unchanged =
        replacement === undefined || (replacement.answer === answer.answer && replacement.evidence === answer.evidence)
      const target = sameImage && currentRules.has(id) && unchanged ? kept : old
      const entries = (target[style] ??= {})
      entries[id] = answer
    }
  }
  const history = [...(previous?.history ?? [])]
  if (Object.keys(old).length > 0) {
    const { definition, checklist, images, date } = previous
    history.push({ definition, checklist, ...(images === undefined ? {} : { images }), date, answers: old })
  }
  return {
    block,
    ...(format === "wide" ? {} : { format }),
    ...(variant === undefined ? {} : { variant }),
    definition,
    checklist,
    judge,
    date,
    images: { ...Object.fromEntries(Object.keys(kept).map((style) => [style, previous.images[style]])), ...images },
    answers: Object.fromEntries(
      styles
        .filter((style) => kept[style] || answers[style])
        .map((style) => [style, { ...kept[style], ...answers[style] }]),
    ),
    ...(history.length === 0 ? {} : { history }),
  }
}

function filedOf(verdictsDir, sheet) {
  const folder = path.join(verdictsDir, sheet.block)
  if (!existsSync(folder)) return []
  return readdirSync(folder)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => ({ file: `${sheet.block}/${file}`, verdict: readJson(path.join(folder, file)) }))
    .filter(
      ({ verdict }) =>
        (verdict.format ?? "wide") === sheet.format &&
        (verdict.variant === sheet.variant || (verdict.variant === undefined && sheet.defaultSample)),
    )
}

function boundImages(verdictsDir, sheet) {
  for (const { verdict } of filedOf(verdictsDir, sheet))
    if (
      verdict.definition === sheet.definition &&
      verdict.checklist === sheet.checklist &&
      verdict.images !== undefined
    )
      return verdict.images
  return undefined
}

function freshPng(root, image, hash) {
  for (const need of existsSync(root) ? readdirSync(root) : []) {
    const file = path.join(root, need, "images", image)
    if (existsSync(file) && pngHash(file) === hash) return file
  }
  return undefined
}

const judgesOf = (verdictsDir, sheet, model) =>
  filedOf(verdictsDir, sheet)
    .map(({ verdict }) => verdict)
    .filter(
      (verdict) =>
        verdict.judge.model !== model &&
        verdict.decisions === undefined &&
        verdict.definition === sheet.definition &&
        verdict.checklist === sheet.checklist,
    )

function retirementsOf({ verdictsDir, sheets, writes, retireSettled, date }) {
  const pending = new Map(writes.map(({ file, verdict }) => [path.relative(verdictsDir, file), verdict]))
  return sheets.map((sheet) => {
    const filed = filedOf(verdictsDir, sheet).map((entry) => ({
      ...entry,
      verdict: pending.get(entry.file) ?? entry.verdict,
    }))
    for (const [file, verdict] of pending)
      if (file.startsWith(`${sheet.block}/`) && !filed.some((entry) => entry.file === file))
        filed.push({ file, verdict })
    const { filed: after, log } = retireSettled(sheet, filed, date)
    return { before: filed, after, log }
  })
}

const judgeModels = new Map([
  ["claude-opus-5-5", { vendor: "anthropic" }],
  ["claude-sonnet-5-5", { vendor: "anthropic" }],
  ["gemini-4-hydrogen-high", { vendor: "google" }],
  ["gemini-4-neon-xhigh", { vendor: "google" }],
  ["gpt-6.2-sol", { vendor: "openai" }],
  ["hy4-flash-free", { vendor: "tencent" }],
  ["claude-sonnet", { vendor: "anthropic", legacy: "Version unknown." }],
  ["gemini-4-hydrogen", { vendor: "google", legacy: "Variant unknown." }],
])

export function assertJudgeVendor({ model, vendor }, { recording = false } = {}) {
  const known = judgeModels.get(model)
  if (known === undefined) throw new Error(`Unknown judge model "${model}".`)
  if (vendor !== known.vendor) throw new Error(`"${model}" requires "${known.vendor}", got "${vendor}".`)
  if (recording && known.legacy !== undefined)
    throw new Error(`Legacy judge "${model}". ${known.legacy} Use the exact model id.`)
}

export function recordAnswers({
  folder,
  answersFile,
  vendor,
  model,
  verdictsDir,
  currentSheet,
  answerIssues,
  acceptsFrozen = (frozen, current) => frozen.checklist === current.checklist,
  dryRun = false,
  decides,
  retireSettled,
  templatedEvidence = () => [],
  freshRoot,
  tolerance = { channelDelta: 8, maxPercent: 0.1 },
  answersOutside = false,
}) {
  if (!vendor?.trim() || !model?.trim()) throw new Error("Give --vendor and --model.")
  assertJudgeVendor({ model, vendor }, { recording: true })
  const inside = path.relative(path.resolve(folder), path.resolve(answersFile))
  if (!answersOutside && (inside.startsWith("..") || path.isAbsolute(inside)))
    throw new Error(
      `The answers file is outside ${folder}: ${answersFile}. Record each judge folder with the answers written in it, or pass --answers-outside when recording a file kept elsewhere on purpose.`,
    )
  if (decides !== undefined && (!decides.rule?.trim() || !decides.reason?.trim()))
    throw new Error("Give --decides <rule id> and --reason <why the majority stands>.")
  const manifest = readJson(path.join(folder, "manifest.json"))
  const shown = readJson(path.join(folder, "images.json"))
  const answers = readJson(answersFile)
  const sheetAt = new Map(
    manifest.sheets.flatMap((frozen) => {
      const sheet = currentSheet(frozen)
      return sheet === undefined ? [] : sheet.styles.map((style) => [imageOf(sheet, style), sheet])
    }),
  )
  const templated = new Set(
    templatedEvidence(answers ?? {}, (image, id) => sheetAt.get(image)?.rules.find((rule) => rule.id === id)).map(
      ({ image, rule }) => `${image}|${rule}`,
    ),
  )
  const expected = new Set()
  const writes = []
  const problems = []
  const faults = []
  const skipped = []
  let asks = 0
  const date = new Date().toISOString().slice(0, 10)
  for (const frozen of manifest.sheets) {
    const sheet = currentSheet(frozen)
    const name = sheetName(sheet)
    const { block, format, definition, checklist, styles, rules } = sheet
    const moved = frozen.definition !== definition
    const bound = boundImages(verdictsDir, sheet)
    const narrowed =
      !acceptsFrozen(frozen, sheet) &&
      rules.length <= frozen.rules.length &&
      rules.every(({ card, id, rule }) =>
        frozen.rules.some((each) => each.id === id && each.card === card && each.rule === rule),
      )
    if ((moved && bound === undefined) || (!acceptsFrozen(frozen, sheet) && !narrowed))
      throw new Error(`${name}: the drawing or checklist changed since rendering. Render it again.`)
    const current = new Set(rules.map(({ id }) => id))
    const frozenAsks =
      frozen.asks ?? Object.fromEntries(frozen.styles.map((style) => [style, frozen.rules.map(({ id }) => id)]))
    for (const [style, ids] of Object.entries(frozenAsks))
      for (const id of ids)
        if (!current.has(id) && Object.hasOwn(answers?.[imageOf(sheet, style)] ?? {}, id))
          skipped.push({ image: imageOf(sheet, style), rule: id, why: "the rule left the checklist" })
    const keptAsks = Object.fromEntries(
      Object.entries(frozenAsks)
        .map(([style, ids]) => [style, ids.filter((id) => current.has(id))])
        .filter(([, ids]) => ids.length > 0),
    )
    const diffs = {}
    if (Object.keys(keptAsks).length === 0) continue
    const asked = requested(sheet, keptAsks)
      .map(([style, checks]) => [style, checks.filter(({ id }) => decides === undefined || id === decides.rule)])
      .filter(([, checks]) => checks.length > 0)
    if (asked.length === 0) continue
    asks += asked.reduce((count, [, checks]) => count + checks.length, 0)
    const received = {}
    const images = {}
    for (const [style, checks] of asked) {
      const image = imageOf(sheet, style)
      if (expected.has(image)) throw new Error(`Duplicate image request: ${image}`)
      expected.add(image)
      const hash = manifest.imageHashes?.[image]
      if (shown[image] !== name || hash !== pngHash(path.join(folder, "images", image)))
        throw new Error(`${image}: the image does not match the frozen index and PNG hash.`)
      const target = bound?.[style]
      if (target === undefined || target === hash) images[style] = hash
      else {
        const fresh = freshRoot === undefined ? undefined : freshPng(freshRoot, image, target)
        const counts =
          fresh === undefined
            ? undefined
            : pixelDeltas(readFileSync(path.join(folder, "images", image)), readFileSync(fresh))
        const summary = counts === undefined ? undefined : summarizeDeltas(counts, tolerance.channelDelta)
        if (summary === undefined || summary.percentOverDelta > tolerance.maxPercent)
          problems.push(
            summary === undefined
              ? `${image} differs from its bound render and no --fresh render with hash ${target} was found to compare.`
              : `${image} changed beyond the pixel tolerance since it was judged (${summary.percentOverDelta.toFixed(4)}% over ${tolerance.channelDelta}).`,
          )
        else {
          images[style] = target
          diffs[style] = {
            judgedHash: hash,
            freshHash: target,
            channelDelta: tolerance.channelDelta,
            percentOverDelta: summary.percentOverDelta,
            maxChannelDelta: summary.maxChannelDelta,
          }
        }
      }
      const given = answers?.[image] ?? {}
      const ids = new Set(checks.map(({ id }) => id))
      const missing = [...ids].filter((id) => !Object.hasOwn(given, id))
      const left = new Set(skipped.filter((each) => each.image === image).map(({ rule }) => rule))
      const extra = Object.keys(given).filter((id) => !ids.has(id) && !left.has(id))
      if (missing.length || extra.length)
        problems.push(
          `${image}: expected ${ids.size} answers, got ${Object.keys(given).length}.` +
            (missing.length ? ` Missing rule ids: ${missing.join(", ")}.` : "") +
            (extra.length ? ` Unexpected rule ids: ${extra.join(", ")}.` : ""),
        )
      received[style] = Object.fromEntries([...ids].map((id) => [id, given[id]]))
    }
    const file = path.join(
      verdictsDir,
      block,
      `${model.replaceAll(/[^a-z0-9.-]/gi, "-")}${format === "wide" ? "" : `-${format}`}${variantSuffix(sheet)}.json`,
    )
    const previous = existsSync(file) ? readJson(file) : undefined
    if (previous && (previous.judge.vendor !== vendor || previous.judge.model !== model))
      throw new Error(`${file} already holds a judgment from ${previous.judge.vendor}/${previous.judge.model}.`)
    let verdict = combined({ previous, answers: received, images, sheet, judge: { vendor, model }, date })
    const keptDiffs = Object.entries(previous?.imageDiffs ?? {}).filter(
      ([style, diff]) => verdict.images[style] === diff.freshHash,
    )
    const imageDiffs = { ...Object.fromEntries(keptDiffs), ...diffs }
    if (Object.keys(imageDiffs).length > 0) verdict = { ...verdict, imageDiffs }
    if (decides !== undefined) {
      if (previous !== undefined && previous.decisions === undefined)
        problems.push(`${name}: ${model} already judged the whole sheet, so it cannot settle a split on it.`)
      const others = judgesOf(verdictsDir, sheet, model)
      for (const [style] of asked) {
        const given = others.map(({ answers }) => answers[style]?.[decides.rule]?.answer)
        if (new Set(given.filter((answer) => answer !== undefined)).size < 2)
          problems.push(
            `${imageOf(sheet, style)}: ${decides.rule}: the recorded judges do not disagree, so there is no split to settle.`,
          )
      }
      const judges = [
        ...others
          .filter(({ answers }) => asked.some(([style]) => answers[style]?.[decides.rule]))
          .map(({ judge }) => judge.model),
        model,
      ]
      verdict = {
        ...verdict,
        decisions: {
          ...previous?.decisions,
          [decides.rule]: { decidedBy: "majority", judges, reason: decides.reason },
        },
      }
    }
    for (const rule of rules) {
      const observed = styles.filter((style) => Object.hasOwn(verdict.answers[style] ?? {}, rule.id))
      const issues = answerIssues(sheet, rule, (style) => verdict.answers[style]?.[rule.id], observed)
      for (const [index, style] of observed.entries())
        if (Object.hasOwn(received[style] ?? {}, rule.id)) {
          const image = imageOf(sheet, style)
          const found = [...issues[index], ...(templated.has(`${image}|${rule.id}`) ? ["templated-evidence"] : [])]
          if (found.length === 0) continue
          faults.push({ image, rule: rule.id, answer: received[style][rule.id]?.answer, issues: found })
          problems.push(`${image}: ${rule.id}: ${found.join(", ")}.`)
        }
    }
    writes.push({ file, verdict, sheet })
  }
  const extra = Object.keys(answers ?? {}).filter((image) => !expected.has(image))
  if (extra.length) problems.push(`Unexpected images: ${extra.join(", ")}.`)
  if (expected.size === 0) problems.push("The manifest asks for no answers.")
  const settle = () =>
    retireSettled === undefined
      ? []
      : retirementsOf({ verdictsDir, sheets: writes.map(({ sheet }) => sheet), writes, retireSettled, date })
  if (dryRun)
    return {
      files: writes.map(({ file }) => file),
      asked: asks,
      faults,
      problems,
      skipped,
      retired: settle().flatMap(({ log }) => log),
    }
  if (problems.length > 0) throw new Error(`Cannot record answers:\n${problems.join("\n")}`)
  for (const { file, verdict } of writes) {
    mkdirSync(path.dirname(file), { recursive: true })
    replaceJson(file, verdict)
  }
  const retired = []
  for (const { before, after, log } of settle()) {
    for (const [at, entry] of after.entries())
      if (entry !== before[at]) replaceJson(path.join(verdictsDir, entry.file), entry.verdict)
    retired.push(...log)
  }
  return { files: writes.map(({ file }) => file), retired, skipped }
}

const slug = (model) => model.replaceAll(/[^a-z0-9.-]/gi, "-")

export function retireVerdicts({
  verdictsDir,
  sheet,
  model,
  reason,
  currentSheet,
  date = new Date().toISOString().slice(0, 10),
}) {
  if (!reason?.trim()) throw new Error("Give --reason for retiring the verdict.")
  if (!model?.trim()) throw new Error("Give a judge model.")
  const separator = sheet.indexOf("--")
  const block = separator < 0 ? sheet : sheet.slice(0, separator)
  const variant = separator < 0 ? undefined : sheet.slice(separator + 2)
  const folder = path.join(verdictsDir, block)
  const onSheet = (
    existsSync(folder)
      ? readdirSync(folder)
          .filter((file) => file.endsWith(".json"))
          .sort()
      : []
  )
    .map((file) => ({ file, verdict: readJson(path.join(folder, file)) }))
    .filter(({ verdict }) => verdict.variant === variant)
  if (onSheet.length === 0) throw new Error(`${sheet} has no verdict file.`)
  const mine = onSheet.filter(({ verdict }) => verdict.judge.model === model)
  if (mine.length === 0) throw new Error(`${sheet} has no verdict from ${model}.`)
  const live = mine.filter(({ verdict }) =>
    Object.values(verdict.answers).some((rules) => Object.keys(rules).length > 0),
  )
  if (live.length === 0) throw new Error(`${sheet} has no answers from ${model} to retire.`)
  const retirements = live.map(({ file, verdict }) => {
    const current = currentSheet({ block, format: verdict.format ?? "wide", variant })
    if (current === undefined) throw new Error(`${sheet} is not a sheet the catalog draws.`)
    return { file, verdict, current }
  })
  return retirements.map(({ file, verdict, current }) => {
    const { definition, checklist, images, imageDiffs, decisions, answers, history = [] } = verdict
    const moved = Object.fromEntries(Object.entries(answers).filter(([, rules]) => Object.keys(rules).length > 0))
    const retired = Object.entries(moved).flatMap(([style, rules]) =>
      Object.keys(rules).map((rule) => ({ style, rule, reasons: [reason], settledBy: [] })),
    )
    replaceJson(path.join(folder, file), {
      block,
      ...(verdict.format === undefined ? {} : { format: verdict.format }),
      ...(variant === undefined ? {} : { variant }),
      definition: current.definition,
      checklist: current.checklist,
      judge: verdict.judge,
      date,
      images: {},
      answers: {},
      history: [
        ...history,
        {
          definition,
          checklist,
          ...(images === undefined ? {} : { images }),
          ...(imageDiffs === undefined ? {} : { imageDiffs }),
          ...(decisions === undefined ? {} : { decisions }),
          date,
          answers: moved,
          retired,
        },
      ],
    })
    return { file: `${block}/${file}`, answers: retired.length }
  })
}

export function renameModel({ verdictsDir, block, from, to, reason, date = new Date().toISOString().slice(0, 10) }) {
  if (!from?.trim() || !to?.trim() || from === to) throw new Error("Give --from and --to, two different model ids.")
  if (!reason?.trim()) throw new Error("Give --reason for the new model id.")
  const folder = path.join(verdictsDir, block)
  const files = existsSync(folder)
    ? readdirSync(folder).filter(
        (file) => file.startsWith(slug(from)) && readJson(path.join(folder, file)).judge.model === from,
      )
    : []
  if (files.length === 0) throw new Error(`${block} has no verdict from ${from}.`)
  const moves = files.map((file) => ({ file, target: `${slug(to)}${file.slice(slug(from).length)}` }))
  for (const { target } of moves)
    if (existsSync(path.join(folder, target))) throw new Error(`${block}/${target} already holds a verdict.`)
  for (const { file, target } of moves) {
    const verdict = readJson(path.join(folder, file))
    const { definition, checklist, images } = verdict
    replaceJson(path.join(folder, target), {
      ...verdict,
      judge: { ...verdict.judge, model: to },
      history: [
        ...(verdict.history ?? []),
        {
          definition,
          checklist,
          ...(images === undefined ? {} : { images }),
          date,
          answers: {},
          renamed: { from, to, reason },
        },
      ],
    })
    rmSync(path.join(folder, file))
  }
  return moves.map(({ file, target }) => ({ from: `${block}/${file}`, to: `${block}/${target}` }))
}
