import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { fitMeasure, formats, offeredStyles, styles } from "@airdesign/taste"
import { beforeAll, expect, it } from "vitest"
import { fontShelf, shelfFolder } from "../../../../tooling/pdf/font-shelf.mjs"
import { loadMeasure } from "./bake-measure.js"
import { FontSource } from "./font-source.js"
import { servedWidths } from "./testing/served-widths.js"

const file = join(import.meta.dirname, "../../../../packages/taste/files/fonts/served-widths.json")
const fonts = new FontSource(fontShelf(shelfFolder), async (url) => {
  throw new Error(`Missing offline font asset ${String(url)}`)
})

beforeAll(async () => {
  await loadFontLayout()
})

it("keeps the served widths taste fits blocks with equal to the served fonts", { timeout: 600_000 }, async () => {
  const made = await servedWidths(fonts)
  if (process.env.SERVED_WIDTHS_WRITE === "1")
    writeFileSync(
      file,
      `${JSON.stringify(made).replace(/[^\u0020-\u007e]/gu, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`)}\n`,
    )
  expect(
    JSON.parse(readFileSync(file, "utf8")),
    "packages/taste/files/fonts/served-widths.json is stale: run SERVED_WIDTHS_WRITE=1 pnpm test:unit apps/api/src/platform/served-widths.test.ts",
  ).toEqual(made)
})

const samples = [
  "Revenue grew 12% to $4.8M in FY2026",
  "Wholesale, retail and direct channels",
  "AVERAGE TICKET SIZE",
  "Lane 1: Metrics, Logs and Traces",
  "Q3 2026 vs Q3 2025 (−4.2 pp)",
  "Tăng trưởng doanh thu theo quý",
  "What has changed",
]

it.for(offeredStyles.map(({ id, theme }) => ({ id, theme })))(
  "fits text in $id no more than half a percent narrower or one percent wider than the served fonts paint it",
  { timeout: 120_000 },
  async ({ theme }) => {
    const texts = Object.keys(theme.textStyles).flatMap((style) =>
      samples.flatMap((chars) =>
        [false, true].map((tabular): doom.Text => ({
          chars,
          spans: tabular ? [{ end: chars.length, figures: "tabular" }] : [],
          paras: [{}],
          style: style as doom.Text["style"],
          resize: "height",
          alignV: "top",
        })),
      ),
    )
    const fold = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [] }] }).doom
    const real = await loadMeasure(
      fonts,
      fold,
      (measure) => {
        for (const text of texts) measure(text, theme, null)
      },
      () => false,
      { requireFonts: true },
    )
    if (real === "fonts") throw new Error("served fonts did not load")
    const off = texts.flatMap((text) => {
      const painted = real(text, theme, null).w
      const fitted = fitMeasure(text, theme, null).w
      return fitted < painted * 0.995 || fitted > painted * 1.01
        ? [`${text.style} ${JSON.stringify(text.chars)}: fit ${fitted.toFixed(1)}, painted ${painted.toFixed(1)}`]
        : []
    })
    expect(off).toEqual([])
  },
)

it.for(styles.filter((style) => !offeredStyles.includes(style)).map(({ id, theme }) => ({ id, theme })))(
  "fits text in the retired $id style by the estimate, as before",
  ({ theme }) => {
    const estimate = doom.measureWith({})
    for (const style of Object.keys(theme.textStyles) as doom.Text["style"][])
      for (const chars of samples) {
        const text: doom.Text = { chars, spans: [], paras: [{}], style, resize: "height", alignV: "top" }
        expect(fitMeasure(text, theme, 300)).toEqual(estimate(text, theme, 300))
      }
  },
)
