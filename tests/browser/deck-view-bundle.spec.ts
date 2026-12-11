import { readFile } from "node:fs/promises"
import { expect, test } from "./deck-test"

test("the deck view's entry stays within its gzip budget and leaves text shaping and the font catalog for later", async () => {
  const { budgets, command, deckViewGzip, deckViewScripts } =
    await import("../../tooling/ci/bundle-budgets/bundle-budgets.mjs")
  const scripts = deckViewScripts("apps/web/dist")
  expect(scripts.length).toBeGreaterThan(0)
  expect(scripts.some((file) => /\/layout-[\w-]{8}\.js$/.test(file))).toBe(false)
  const files = await Promise.all(scripts.map((file) => readFile(`apps/web/dist/${file}`)))
  expect(scripts.filter((_, index) => files[index]?.includes("ofl/abeezee"))).toEqual([])
  const { total } = deckViewGzip("apps/web/dist")
  console.log(`deck view entry: ${String(total)} bytes gzip in ${String(scripts.length)} files`)
  expect(total, `the deck view entry is over its gzip budget: run ${command} to see what grew`).toBeLessThanOrEqual(
    budgets.deckViewGzip,
  )
})
