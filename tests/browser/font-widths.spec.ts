import { expect } from "@playwright/test"
import { servedFontAlias } from "../../packages/fonts/src/index.ts"
import { test } from "./deck-test"
import { cssFamily, measureFaces } from "./font-widths.ts"

test("font measurement leaves the agent tool catalog loadable by native modules", async ({ page }) => {
  expect(cssFamily("Arial")).toContain(servedFontAlias("Arimo"))
  expect(Object.keys(await measureFaces(page, ["Arial"], "x")).length).toBe(4)
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const catalog = await packageBuild(process.cwd(), "@airdesign/catalog")
  expect(catalog.projectTools(catalog.catalog).length).toBeGreaterThan(0)
})
