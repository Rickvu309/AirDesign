import { expect, it } from "vitest"

import { blocksByNeed } from "./blocks/block-list.js"
import { formats } from "./index.js"
import { filesDir, fs, nodePath } from "./package-files.js"
import { cards, sheetsOf } from "./testing/cards.js"
import { auditSheet, verdictsOf } from "./testing/verdicts.js"

it("keeps the failing verdict pairs at the recorded ceiling, which only goes down", { timeout: 120_000 }, () => {
  const all = cards()
  let failing = 0
  for (const { name } of Object.values(blocksByNeed).flat()) {
    const filed = verdictsOf(name)
    const judged = new Set(["wide", ...filed.map(({ verdict }) => verdict.format ?? "wide")])
    for (const format of formats.filter(({ name: each }) => judged.has(each)))
      for (const sheet of sheetsOf(name, all, format)) {
        if (format.name !== "wide" && sheet.variant !== undefined && !sheet.defaultSample) continue
        failing += auditSheet(sheet, filed).pairs.filter(({ reasons }) => reasons.length > 0).length
      }
  }
  const { failingPairs } = JSON.parse(
    fs().readFileSync(nodePath().join(filesDir(), "verdict-ceiling.json"), "utf8"),
  ) as { failingPairs: number }
  expect(failing, `failing verdict pairs; packages/taste/files/verdict-ceiling.json records ${failingPairs}`).toBe(
    failingPairs,
  )
})
