import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { PNG } from "pngjs"

import { carriedVerdict, compareSheetImages } from "./judge-migrate.mjs"
import { pngHash } from "./judge-record.mjs"

const letters = {
  S: [15, 16, 16, 14, 1, 1, 30],
  A: [14, 17, 17, 31, 17, 17, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  E: [31, 16, 16, 30, 16, 16, 31],
  C: [15, 16, 16, 16, 16, 16, 15],
  O: [14, 17, 17, 17, 17, 17, 14],
  T: [31, 4, 4, 4, 4, 4, 4],
}

function pageWith(word) {
  const png = new PNG({ width: 800, height: 450 })
  png.data.fill(255)
  const unit = 8
  for (const [letter, glyph] of [...word].entries()) {
    for (const [row, bits] of letters[glyph].entries()) {
      for (let column = 0; column < 5; column++) {
        if ((bits & (1 << (4 - column))) === 0) continue
        for (let y = 0; y < unit; y++) {
          for (let x = 0; x < unit; x++) {
            const pixel = (png.width * (56 + row * unit + y) + 96 + (6 * letter + column) * unit + x) * 4
            png.data.fill(24, pixel, pixel + 3)
          }
        }
      }
    }
  }
  return png
}

const tolerance = { channelDelta: 8, maxPercent: 0.1 }

const sheet = {
  styles: ["neutral", "midnight"],
  definition: "drawing",
  checklist: "full checklist",
  rules: [{ id: "label" }],
}
const answer = { answer: "yes", evidence: "I see the label above its figure." }
const dropped = { answer: "yes", evidence: "A title sits above the numbers." }
const verdict = {
  definition: sheet.definition,
  checklist: "legacy",
  date: "2026-11-29",
  answers: {
    neutral: { label: answer, "retired-rule": dropped },
    midnight: { label: answer },
  },
}
const carry = (compared) =>
  carriedVerdict({
    verdict,
    sheet,
    images: compared.images,
    comparisons: compared.comparisons,
    legacyChecklist: "legacy",
  })

function compare(freshPage, inspect) {
  const folder = mkdtempSync(path.join(os.tmpdir(), "judge-carry-test-"))
  try {
    const priorImage = (style) => path.join(folder, `before-${style}.png`)
    const freshImage = (style) => path.join(folder, `now-${style}.png`)
    const prior = PNG.sync.write(pageWith("SALES"))
    for (const style of sheet.styles) {
      writeFileSync(priorImage(style), prior)
      writeFileSync(freshImage(style), style === "neutral" ? prior : PNG.sync.write(freshPage))
    }
    inspect(compareSheetImages({ sheet, priorImage, freshImage, tolerance }), freshImage)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

test("refuses to carry a sheet with one changed word", () => {
  compare(pageWith("COSTS"), (compared) => {
    assert.equal(carry(compared), undefined)
    assert.deepEqual(compared.reasons, ["pixel-tolerance-exceeded"])
    assert.ok(compared.comparisons[1].percentOverDelta > 0.1)
    assert.equal(compared.comparisons[1].maxChannelDelta, 231)
  })
})

test("carries antialiasing-only differences and binds the fresh PNG with its diff", () => {
  const softened = pageWith("SALES")
  const sharp = Buffer.from(softened.data)
  for (let i = 4; i < sharp.length - 4; i += 4)
    if (sharp[i] === 255 && (sharp[i - 4] === 24 || sharp[i + 4] === 24)) softened.data.fill(247, i, i + 3)
  compare(softened, (compared, freshImage) => {
    const migrated = carry(compared)
    assert.ok(migrated)
    assert.equal(migrated.checklist, sheet.checklist)
    assert.equal(migrated.date, verdict.date)
    assert.deepEqual(migrated.answers, { neutral: { label: answer }, midnight: { label: answer } })
    assert.deepEqual(migrated.history[0].answers, { neutral: { "retired-rule": dropped } })
    assert.notEqual(migrated.imageDiffs.midnight.judgedHash, migrated.imageDiffs.midnight.freshHash)
    assert.equal(migrated.imageDiffs.midnight.freshHash, pngHash(freshImage("midnight")))
    assert.equal(migrated.imageDiffs.midnight.freshHash, migrated.images.midnight)
    assert.equal(migrated.imageDiffs.midnight.percentOverDelta, 0)
    assert.equal(migrated.imageDiffs.midnight.maxChannelDelta, 8)
    assert.equal(compared.comparisons[1].medianChangedDelta, 8)
    assert.equal(carry({ ...compared, images: undefined }), undefined)
    assert.equal(
      carriedVerdict({
        verdict: { ...migrated, definition: "former drawing" },
        sheet,
        images: compared.images,
        comparisons: compared.comparisons,
        legacyChecklist: "legacy",
      }),
      undefined,
    )
  })
})
