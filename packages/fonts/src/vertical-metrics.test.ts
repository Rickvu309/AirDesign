import { readFile } from "node:fs/promises"
import * as hb from "harfbuzzjs"
import { expect, test } from "vitest"
import catalog from "./catalog.json" with { type: "json" }
import { fontRevision, verticalMetrics } from "./index.js"
import table from "./vertical-metrics.json" with { type: "json" }

test("the table is generated from the catalog's revision", () => {
  expect(table.revision).toBe(fontRevision)
})

test("every catalog family has vertical metrics and unknown fonts have none", () => {
  const missing = [...catalog.families.map(({ family }) => family), "Liberation Sans Narrow"].filter(
    (family) => verticalMetrics(family) === undefined,
  )
  expect(missing).toEqual([])
  expect(verticalMetrics("Not A Font")).toBeUndefined()
})

test("twins and named faces read their catalog family's metrics", () => {
  expect(verticalMetrics("Arial")).toEqual(verticalMetrics("Arimo"))
  expect(verticalMetrics("Inter Medium")).toEqual(verticalMetrics("Inter"))
  expect(verticalMetrics("Inter")).toEqual({ ascent: 0.96875, descent: 0.24121, xHeight: 0.5459 })
})

test.each([
  ["Geist", "../../../apps/api/fonts/Geist[wght].ttf"],
  ["IBM Plex Sans", `../../../apps/api/fonts/${fontRevision}/ofl/ibmplexsans/IBMPlexSans[wdth,wght].ttf`],
])("%s matches harfbuzz's horizontal extents", async (family, path) => {
  const blob = new hb.Blob(new Uint8Array(await readFile(new URL(path, import.meta.url))))
  const face = new hb.Face(blob)
  const font = new hb.Font(face)
  font.setScale(face.upem, face.upem)
  const { ascender, descender } = font.hExtents()
  const metrics = verticalMetrics(family)
  expect(metrics?.ascent).toBeCloseTo(ascender / face.upem, 4)
  expect(metrics?.descent).toBeCloseTo(-descender / face.upem, 4)
})
