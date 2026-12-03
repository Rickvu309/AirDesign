import { expect, it } from "vitest"

import { blocksByNeed } from "./blocks/block-list.js"
import { formats } from "./index.js"
import { filesDir, fs, nodePath } from "./package-files.js"
import { cards, sheetsOf } from "./testing/cards.js"
import { auditSheet, verdictsOf } from "./testing/verdicts.js"

const imageOf = (
  { block, variant, defaultSample }: { block: string; variant?: string; defaultSample?: true },
  style: string,
) => `${block}${variant === undefined || defaultSample ? "" : `--${variant}`}-${style}.png`
const recorded = <T>(file: string) => JSON.parse(fs().readFileSync(nodePath().join(filesDir(), file), "utf8")) as T

it(
  "keeps the failing verdict pairs at the recorded ceiling and lists the provisional ones",
  { timeout: 120_000 },
  () => {
    const all = cards()
    let failing = 0
    const provisional: string[] = []
    for (const { name } of Object.values(blocksByNeed).flat()) {
      const filed = verdictsOf(name)
      const judged = new Set(["wide", ...filed.map(({ verdict }) => verdict.format ?? "wide")])
      for (const format of formats.filter(({ name: each }) => judged.has(each)))
        for (const sheet of sheetsOf(name, all, format)) {
          if (format.name !== "wide" && sheet.variant !== undefined && !sheet.defaultSample) continue
          for (const pair of auditSheet(sheet, filed).pairs) {
            if (pair.provisional) provisional.push(`${format.name}/${imageOf(sheet, pair.style)}/${pair.rule}`)
            else if (pair.reasons.length > 0) failing++
          }
        }
    }
    const { failingPairs } = recorded<{ failingPairs: number }>("verdict-ceiling.json")
    expect(failing, `failing verdict pairs; packages/taste/files/verdict-ceiling.json records ${failingPairs}`).toBe(
      failingPairs,
    )
    const { pairs } = recorded<{ pairs: readonly string[] }>("verdict-provisional.json")
    expect(
      provisional.sort(),
      "pairs only Anthropic models settle; packages/taste/files/verdict-provisional.json lists them until another vendor confirms each",
    ).toEqual([...pairs].sort())
  },
)
