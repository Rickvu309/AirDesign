import { expect, it } from "vitest"

import { offeredStyles } from "./index.js"
import { type DrawingCode, digest, drawingsOf, ownCode, sheetOf, type Sheet } from "./testing/cards.js"
import { auditSheet, type Filed } from "./testing/verdicts.js"

const [house] = offeredStyles
const block = "agenda"

const judgedOn = (code: DrawingCode): Sheet => ({
  ...sheetOf(block),
  styles: code.styles.map(({ id }) => id),
  definition: digest(drawingsOf(block, code)),
})

const verdictBy = (sheet: Sheet, model: string): Filed => ({
  file: `${block}/${model}.json`,
  verdict: {
    block,
    judge: { vendor: "anthropic", model },
    definition: sheet.definition,
    checklist: sheet.checklist,
    date: "2026-12-09",
    images: Object.fromEntries(sheet.styles.map((style) => [style, `sha256:${"a".repeat(64)}`])),
    answers: Object.fromEntries(
      sheet.styles.map((style) => [
        style,
        Object.fromEntries(
          sheet.rules.map((rule) => [rule.id, { answer: "yes", evidence: `The ${style} drawing meets ${rule.id}.` }]),
        ),
      ]),
    ),
  },
})

it(
  "fails every pair of a House sheet once House draws the block differently and nobody judges it again",
  { timeout: 30_000 },
  () => {
    const code = { ...ownCode, styles: [house!] }
    const judged = judgedOn(code)
    const filed = [verdictBy(judged, "claude-opus-5-5"), verdictBy(judged, "claude-sonnet-5-5")]
    const settled = auditSheet(judged, filed).pairs
    expect(settled.length).toBeGreaterThan(0)
    expect(settled.filter((pair) => !pair.provisional && pair.reasons.length > 0)).toEqual([])

    const { textStyles } = house!.theme
    const redrawnHouse = {
      ...house!,
      theme: {
        ...house!.theme,
        textStyles: { ...textStyles, body: { ...textStyles.body, size: textStyles.body.size + 4 } },
      },
    }
    const redrawn = judgedOn({ ...code, styles: [redrawnHouse] })
    expect(redrawn.definition).not.toBe(judged.definition)
    const stale = auditSheet(redrawn, filed).pairs
    expect(stale.length).toBe(settled.length)
    for (const pair of stale) {
      expect(pair.provisional).toBe(false)
      expect(pair.reasons).toContain("stale-checklist-or-drawing")
    }
  },
)
