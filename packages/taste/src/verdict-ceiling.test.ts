import { expect, it } from "vitest"

import { blocksByNeed } from "./catalog/block-list.js"
import { formats, offeredStyles } from "./index.js"
import { filesDir, fs, nodePath } from "./variables/index.js"
import { cards, ownCode, sheetsOf } from "./testing/cards.js"
import { verdictStandingFault } from "./testing/verdict-standing.js"
import { auditSheet, verdictsOf } from "./testing/verdicts.js"

const sheetName = ({ block, variant, defaultSample }: { block: string; variant?: string; defaultSample?: true }) =>
  `${block}${variant === undefined || defaultSample ? "" : `--${variant}`}`
const imageOf = (
  { block, variant, defaultSample }: { block: string; variant?: string; defaultSample?: true },
  style: string,
) => `${block}${variant === undefined || defaultSample ? "" : `--${variant}`}-${style}.png`
const recorded = <T>(file: string) => JSON.parse(fs().readFileSync(nodePath().join(filesDir(), file), "utf8")) as T

it(
  "keeps the failing verdict pairs at or below the recorded ceiling and counts the provisional ones",
  { timeout: 120_000 },
  () => {
    expect(ownCode.styles.map(({ id }) => id)).toEqual(expect.arrayContaining(offeredStyles.map(({ id }) => id)))
    const all = cards()
    let failing = 0
    const provisional: string[] = []
    const stale = new Set<string>()
    for (const { name } of Object.values(blocksByNeed).flat()) {
      const filed = verdictsOf(name)
      const judged = new Set(["wide", ...filed.map(({ verdict }) => verdict.format ?? "wide")])
      for (const format of formats.filter(({ name: each }) => judged.has(each)))
        for (const sheet of sheetsOf(name, all, format)) {
          if (format.name !== "wide" && sheet.variant !== undefined && !sheet.defaultSample) continue
          for (const pair of auditSheet(sheet, filed).pairs) {
            if (pair.provisional) provisional.push(`${format.name}/${imageOf(sheet, pair.style)}/${pair.rule}`)
            else if (pair.reasons.length > 0) failing++
            if (!pair.provisional && pair.reasons.includes("stale-checklist-or-drawing"))
              stale.add(`${format.name}/${sheetName(sheet)}`)
          }
        }
    }
    const { failingPairs } = recorded<{ failingPairs: number }>("verdict-ceiling.json")
    const countsFile = process.env.VERDICT_COUNTS_FILE
    if (countsFile)
      fs().writeFileSync(
        countsFile,
        JSON.stringify({ failing, provisional: provisional.length, ceiling: failingPairs, stale: [...stale].sort() }),
      )
    const fault = verdictStandingFault({
      failing,
      ceiling: failingPairs,
      provisional,
      final: process.env.VERDICTS_FINAL === "1",
    })
    expect(fault).toBeUndefined()
  },
)
