import { readFile, readdir } from "node:fs/promises"
import { expect, test } from "./deck-test"

test("the deck view's entry stays within its gzip budget and leaves text shaping and the font catalog for later", async () => {
  const { budgets, command, deckViewGzip, deckViewScripts, moduleSizes } =
    await import("../../tooling/ci/bundle-budgets/bundle-budgets.mjs")
  const scripts = deckViewScripts("apps/web/dist")
  expect(scripts.length).toBeGreaterThan(0)
  const modules = Object.keys(moduleSizes("apps/web/dist"))
  expect(modules.some((name) => name.endsWith("/src/deck-view/deck-view.tsx"))).toBe(true)
  expect(modules.filter((name) => /\/harfbuzzjs\/|^packages\/fonts\/src\/layout\.ts$/.test(name))).toEqual([])
  const files = await Promise.all(scripts.map((file) => readFile(`apps/web/dist/${file}`)))
  expect(scripts.filter((_, index) => files[index]?.includes("ofl/abeezee"))).toEqual([])
  const { total } = deckViewGzip("apps/web/dist")
  console.log(`deck view entry: ${String(total)} bytes gzip in ${String(scripts.length)} files`)
  expect(total, `the deck view entry is over its gzip budget: run ${command} to see what grew`).toBeLessThanOrEqual(
    budgets.deckViewGzip,
  )
})

test("the editor never imports the studio's first file, so a tab starts the app once", async () => {
  const entry = /\/assets\/(index-[\w-]{8}\.js)/.exec(await readFile("apps/web/dist/index.html", "utf8"))?.[1]
  expect(entry).toBeDefined()
  const editors = (await readdir("apps/web/dist/assets")).filter((file) => /^editor-[\w-]{8}\.js$/.test(file))
  expect(editors.length).toBeGreaterThan(0)
  for (const file of editors) expect(await readFile(`apps/web/dist/assets/${file}`, "utf8")).not.toContain(entry)
})
