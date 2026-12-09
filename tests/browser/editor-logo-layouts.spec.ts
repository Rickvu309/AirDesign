import { writeFile } from "node:fs/promises"
import { expect } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { test } from "./api-stack"
import { landProps, openEditor, serveOriginals } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"
import { assetOf, pictures, stored } from "./logo-pictures"

test.use({ viewport: { width: 1600, height: 1000 } })

const layouts = { wall: "consulting", strip: "midnight" } as const

for (const [layout, style] of Object.entries(layouts) as [keyof typeof layouts, string][])
  test(`an agent's ${layout} of logos on ${style} prints every logo whole and in text2 @pdf`, async ({
    page,
    context,
    stack,
  }) => {
    const { logoScripts } = await import("../../packages/agent/src/testing/logo-scripts.ts")
    const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
    const taste: typeof import("../../packages/taste/src/index.ts") = await packageBuild(
      process.cwd(),
      "@airdesign/taste",
    )
    await recordPrints(page)
    await serveOriginals(page, stack.originals)
    const opened = await openEditor(page, context, stack)
    const execute = async (script: string) => {
      const blocks = await stack.toolBlocks("airdesign_execute", { deck: opened.deck, script }, opened.cookie)
      return JSON.parse(blocks.find((block) => block.type === "text")?.text ?? "{}") as Record<string, unknown>
    }
    const theme = taste.style(style)!.theme
    const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
    const saved = doom.readFold(
      (await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold,
    )
    await landProps(stack, opened, doom.deckOf(saved!).id, { theme })
    expect(await execute(`remove({ targets: get({ target: "${opened.slide}" }).children })`)).toMatchObject({
      ok: true,
    })
    const built = await execute(`${logoScripts[layout](opened.slide)}\nlogos`)
    expect(built).toMatchObject({ ok: true })
    const ids = built.result as readonly string[]
    await expect(pictures(page)).toHaveCount(ids.length)

    const slide = (await page.locator("[data-slide-box]").first().boundingBox())!
    const boxes = []
    for (const id of ids) {
      const shown = (await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox())!
      const size = doom.mediaSize((await stored(stack, opened, (await assetOf(stack, opened, id))!.asset))!)!
      boxes.push({
        x: (shown.x - slide.x) / slide.width,
        y: (shown.y - slide.y) / slide.height,
        w: shown.width / slide.width,
        h: shown.height / slide.height,
        ratio: Math.round((size.width / size.height) * 100) / 100,
        ink: theme.colors.text2,
      })
    }

    await openExport(page)
    await dialog(page).getByRole("button", { name: exportCopy.action }).click()
    await expect.poll(async () => (await printTitles(page)).length).toBe(1)
    const { logoLayoutPdf, logoLayoutSlide } = await import("../../tooling/pdf/pdf-sample.mjs")
    await writeFile(logoLayoutSlide(layout), JSON.stringify({ background: theme.colors.background, boxes }))
    await writeFile(logoLayoutPdf(layout), await page.pdf({ preferCSSPageSize: true, printBackground: true }))
  })
