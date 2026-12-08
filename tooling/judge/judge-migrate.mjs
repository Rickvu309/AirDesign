import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { pixelDeltas, summarizeDeltas } from "./judge-pixels.mjs"
import { pngHash, readJson, replaceJson, writeJson } from "./judge-record.mjs"
import { imageOf, requested, sheetName } from "./judge-sheet.mjs"

const hash = (bytes) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`

export function compareSheetImages({ sheet, priorImage, freshImage, tolerance }) {
  const { channelDelta, maxPercent } = tolerance
  const totals = new Uint32Array(256)
  const comparisons = sheet.styles.map((style) => {
    const fresh = readFileSync(freshImage(style))
    const source = priorImage(style)
    const prior = source === undefined ? undefined : readFileSync(source)
    const freshHash = hash(fresh)
    if (prior === undefined) return { style, freshHash, reason: "missing-judged-png" }
    const priorHash = hash(prior)
    const counts = pixelDeltas(prior, fresh)
    if (counts === undefined) return { style, source, priorHash, freshHash, reason: "png-size-changed" }
    for (const [delta, count] of counts.entries()) totals[delta] += count
    const summary = summarizeDeltas(counts, channelDelta)
    const reason = summary.percentOverDelta > maxPercent ? "pixel-tolerance-exceeded" : undefined
    return { style, source, priorHash, freshHash, channelDelta, ...summary, reason }
  })
  const reasons = [...new Set(comparisons.flatMap(({ reason }) => (reason === undefined ? [] : [reason])))]
  return {
    comparisons,
    reasons,
    ...(totals.some((count) => count > 0)
      ? {
          pixelDiff: {
            ...summarizeDeltas(totals, channelDelta),
            worstImagePercentOverDelta: Math.max(...comparisons.map(({ percentOverDelta = 0 }) => percentOverDelta)),
          },
        }
      : {}),
    ...(reasons.length === 0
      ? { images: Object.fromEntries(comparisons.map(({ style, freshHash }) => [style, freshHash])) }
      : {}),
  }
}

const matches = (sheet, verdict) =>
  (verdict.format ?? "wide") === sheet.format &&
  (verdict.variant === sheet.variant || (verdict.variant === undefined && sheet.defaultSample))

function carryIssues({ verdict, sheet, images, legacyChecklist }) {
  const reasons = []
  if (verdict.definition !== sheet.definition) reasons.push("drawing-changed")
  if (![legacyChecklist, sheet.checklist].includes(verdict.checklist)) reasons.push("checklist-changed")
  if (images && verdict.images && sheet.styles.some((style) => verdict.images[style] !== images[style]))
    reasons.push("binding-differs")
  return reasons
}

export function carriedVerdict({ verdict, sheet, images, comparisons, legacyChecklist }) {
  if (images === undefined || carryIssues({ verdict, sheet, images, legacyChecklist }).length > 0) return undefined

  const ruleIds = new Set(sheet.rules.map(({ id }) => id))
  const answers = {}
  const obsolete = {}
  for (const [style, entries] of Object.entries(verdict.answers))
    for (const [id, answer] of Object.entries(entries)) {
      const target = sheet.styles.includes(style) && ruleIds.has(id) ? answers : obsolete
      const byStyle = (target[style] ??= {})
      byStyle[id] = answer
    }
  const history = [...(verdict.history ?? [])]
  if (Object.keys(obsolete).length > 0) {
    const { definition, checklist, date, images: priorImages } = verdict
    history.push({ definition, checklist, date, ...(priorImages ? { images: priorImages } : {}), answers: obsolete })
  }
  const imageDiffs = Object.fromEntries(
    comparisons.map(({ style, priorHash, freshHash, channelDelta, percentOverDelta, maxChannelDelta }) => [
      style,
      { judgedHash: priorHash, freshHash, channelDelta, percentOverDelta, maxChannelDelta },
    ]),
  )
  return {
    ...verdict,
    checklist: sheet.checklist,
    images,
    imageDiffs,
    answers,
    ...(history.length > 0 ? { history } : {}),
  }
}

export async function migrateVerdicts({
  provenanceFile,
  freshRoot,
  out,
  catalog,
  verdictsDir,
  verdictsOf,
  digest,
  tolerance,
  auditSheet,
  conditionOf,
  commitFolder,
  planBatches,
  writeJudgeFiles,
}) {
  const sources = readJson(provenanceFile)
  const { blocks, sheetOf, sheetsOf } = catalog
  const fresh = new Map(
    [...new Set([...blocks.values()].map(({ need }) => need))].map((need) => [
      need,
      readJson(path.join(freshRoot, need, "manifest.json")),
    ]),
  )
  const proofs = []
  const full = []
  const needCounts = {}
  const pairReasons = {}
  const writes = []
  const grouped = []
  const freshFile = (block, image) => path.join(freshRoot, blocks.get(block).need, "images", image)
  for (const { name: block, need } of blocks.values()) {
    const filed = verdictsOf(block, verdictsDir)
    const formats = new Set(["wide", ...filed.map(({ verdict }) => verdict.format ?? "wide")])
    const pairs = []
    for (const format of formats)
      for (const sheet of sheetsOf(block, format)) {
        if (format !== "wide" && sheet.variant !== undefined && !sheet.defaultSample) continue
        const name = sheetName(sheet)
        const rendered = fresh.get(need)
        const drawn = rendered.sheets.find((each) => each.format === sheet.format && sheetName(each) === name)
        if (drawn?.definition !== sheet.definition || drawn.checklist !== sheet.checklist)
          throw new Error(`${name}: fresh render does not hold the current drawing and checklist.`)
        const existing = filed.filter(({ verdict }) => matches(sheet, verdict))
        const legacyChecklist = digest(sheet.rules.map(({ card, id, rule }) => ({ card, id, rule })))
        const proof = compareSheetImages({
          sheet,
          tolerance,
          freshImage: (style) => freshFile(block, imageOf(sheet, style)),
          priorImage: (style) => {
            const source = sources[imageOf(sheet, style)]
            return source?.kind === "previous editor render" && source.definition === sheet.definition
              ? source.file
              : undefined
          },
        })
        for (const { style, priorHash, freshHash } of proof.comparisons) {
          const image = imageOf(sheet, style)
          if (rendered.imageHashes[image] !== freshHash) throw new Error(`${image}: fresh PNG changed after rendering.`)
          if (priorHash !== undefined && sources[image].sha256 !== priorHash)
            throw new Error(`${image}: prior PNG changed after it was catalogued.`)
        }
        const reasons = [
          ...new Set([
            ...proof.reasons,
            ...(existing.length === 0 ? ["missing-verdict"] : []),
            ...existing.flatMap(({ verdict }) =>
              carryIssues({ verdict, sheet, images: proof.images, legacyChecklist }),
            ),
          ]),
        ]
        const identity = { block, format, ...(sheet.variant === undefined ? {} : { variant: sheet.variant }) }
        proofs.push({
          ...identity,
          sheet: name,
          need,
          status: reasons.length ? "unbound" : "bound",
          reasons,
          comparisons: proof.comparisons,
          pixelDiff: proof.pixelDiff,
        })
        if (reasons.length > 0) {
          full.push({ sheet, need, ...identity, reasons, answers: sheet.styles.length * sheet.rules.length })
          continue
        }
        const migrated = existing.map(({ file, verdict }) => ({
          file,
          verdict: carriedVerdict({
            verdict,
            sheet,
            images: proof.images,
            comparisons: proof.comparisons,
            legacyChecklist,
          }),
        }))
        writes.push(...migrated)
        for (const { style, rule, reasons } of auditSheet(sheet, migrated).pairs) {
          if (reasons.length === 0) continue
          pairs.push({ ...identity, image: imageOf(sheet, style), rule, reasons })
          needCounts[need] = (needCounts[need] ?? 0) + 1
          for (const reason of reasons) pairReasons[reason] = (pairReasons[reason] ?? 0) + 1
        }
      }
    if (pairs.length > 0) grouped.push({ block, need, count: pairs.length, pairs })
  }

  const pairs = grouped.flatMap(({ pairs }) => pairs)
  await commitFolder(out, async (partial) => {
    const batches = pairs.length === 0 ? [] : planBatches(pairs, { blocks, sheetOf })
    const fullBatches = Map.groupBy(
      full.map(({ sheet }) => sheet),
      ({ format }) => format,
    )
    for (const [format, sheets] of fullBatches)
      batches.push({ name: fullBatches.size === 1 ? "full" : path.join("full", format), sheets })
    const required = ["reask.json", "binding-proof.json"]
    for (const { name, sheets } of batches) {
      const folder = path.join(partial, "reask", name)
      const images = path.join(folder, "images")
      mkdirSync(images, { recursive: true })
      for (const sheet of sheets)
        for (const [style] of requested(sheet, sheet.asks)) {
          const image = imageOf(sheet, style)
          const target = path.join(images, image)
          copyFileSync(freshFile(sheet.block, image), target)
          if (pngHash(target) !== fresh.get(blocks.get(sheet.block).need).imageHashes[image])
            throw new Error(`${image}: copied PNG differs from the fresh render.`)
        }
      required.push(
        ...writeJudgeFiles(folder, sheets, conditionOf, path.join(out, "reask", name)).map((file) =>
          path.join("reask", name, file),
        ),
      )
    }
    writeJson(path.join(partial, "reask.json"), {
      count: pairs.length,
      needs: needCounts,
      reasons: pairReasons,
      full: full.map(({ sheet, ...entry }) => ({ ...entry, sheet: sheetName(sheet) })),
      blocks: grouped,
    })
    writeJson(path.join(partial, "binding-proof.json"), {
      tolerance,
      bound: proofs.length - full.length,
      unbound: full.length,
      verdicts: writes.length,
      sheets: proofs,
    })
    return required
  })

  for (const { file, verdict } of writes) replaceJson(path.join(verdictsDir, file), verdict)
}
