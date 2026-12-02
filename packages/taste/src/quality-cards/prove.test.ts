import { globSync } from "node:fs"
import { expect, it } from "vitest"

import { styles } from "../index.js"
import { testQualityCards } from "../testing/quality-cards.js"

testQualityCards("prove")

it("checks calendar-heat-map measures in a file for every base style", () => {
  const folder = new URL("../quality-cards-calendar-heat-map/", import.meta.url)
  const files = globSync("*.test.ts", { cwd: folder }).sort()
  expect(files).toEqual(styles.map(({ id }) => `${id}.test.ts`).sort())
})
