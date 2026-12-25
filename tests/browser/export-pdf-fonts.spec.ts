import { fontRoutes } from "../../packages/fonts/src/index.ts"
import { expect, type BrowserContext, type Page } from "@playwright/test"
import { exportCopy, exportFileCopy } from "../../apps/web/src/copy/export-copy"
import { test, type Stack } from "./api-stack"
import { landOffScreen, newDeck, spot } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"
import { endableWait, quickWaits, servedRetryWaits } from "./quick-waits"

test.use({ viewport: { width: 1600, height: 1000 } })

const printPages = (page: Page) => page.locator("[data-print-sheet] [data-print-page]")

const outputFontWait = 10_000

async function montserratDeck(page: Page, context: BrowserContext, stack: Stack): Promise<string> {
  const made = await newDeck(page, context, stack)
  await landOffScreen(stack, made, [
    {
      id: "t:7",
      type: "shape",
      parent: made.slide,
      props: {
        box: spot(160, 700, 1200, 120),
        text: {
          chars: "Quarter four revenue",
          spans: [{ end: 20, font: "Montserrat" }],
          paras: [{}],
          style: "body",
          resize: "fixed",
          alignV: "top",
        },
      },
    },
  ])
  return `/s/${made.deck}`
}

for (const font of ["slow", "unserved", "corrupt", "hung"] as const) {
  test(`PDF export handles a ${font} font before opening print, a broken one in the fallback with a notice`, async ({
    page,
    context,
    stack,
  }) => {
    await recordPrints(page)
    if (font === "unserved") await quickWaits(page, servedRetryWaits)
    const endOutputWait = font === "hung" ? await endableWait(page, outputFontWait) : undefined
    const deck = await montserratDeck(page, context, stack)
    let asked = false
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(
      (url) =>
        (url.pathname === fontRoutes.family.path || url.pathname === fontRoutes.file.path) &&
        url.searchParams.get("family") === "Montserrat",
      async (route, request) => {
        asked = true
        const file = new URL(request.url()).pathname === fontRoutes.file.path
        if (font === "unserved" && !file) await route.fulfill({ status: 503 })
        else if (font === "corrupt" && file) await route.fulfill({ status: 200, body: "not a font" })
        else if ((font === "slow" || font === "hung") && !file) {
          await held
          await route.continue()
        } else await route.continue()
      },
    )
    try {
      await page.goto(deck, { waitUntil: "domcontentloaded" })
      await expect(page.locator("[data-editor-ready]")).toBeVisible()
      await expect(page.locator('[data-slide-box] [data-node="t:7"] [data-font-pending]')).toBeVisible()
      await expect.poll(() => asked).toBe(true)
      await openExport(page)
      await dialog(page).getByRole("button", { name: exportCopy.action }).click()
      if (endOutputWait !== undefined) {
        await expect(page.locator("[data-print-sheet]")).toBeAttached()
        expect(await printTitles(page)).toEqual([])
        await endOutputWait()
      }
      if (font !== "slow") {
        await expect.poll(() => printTitles(page), { timeout: 20_000 }).toHaveLength(1)
        await expect(printPages(page)).toHaveCount(1)
        const printedRun = printPages(page).locator('[data-node="t:7"] [data-run]')
        await expect(printedRun).toHaveText("Quarter four revenue")
        await expect(printedRun).not.toHaveAttribute("data-font-pending")
        await expect(printedRun).toHaveCSS("font-family", /airdesign-face-.*family%3DGeist%26/)
        await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
        await expect(page.getByText(exportFileCopy.deck.fontsFailed)).toBeVisible()
        await expect(page.locator('[data-slide-box] [data-node="t:7"] [data-font-pending]')).toHaveCount(0)
      } else {
        await expect(dialog(page)).toBeVisible()
        const stoppedWaiting = await dialog(page)
          .waitFor({ state: "detached", timeout: 1_500 })
          .then(
            () => true,
            () => false,
          )
        expect(stoppedWaiting).toBe(false)
        expect(await printTitles(page)).toEqual([])
        release()
        await expect.poll(() => printTitles(page)).toHaveLength(1)
        const printedRun = printPages(page).locator('[data-node="t:7"] [data-run]')
        await expect(printedRun).not.toHaveAttribute("data-font-pending")
        await expect(printedRun).toHaveCSS("font-family", /airdesign-face-.*family%3DMontserrat%26/)
        expect(
          await printedRun.evaluate((run) => {
            const family = getComputedStyle(run).fontFamily.replaceAll('"', "")
            return [...document.fonts].some((face) => face.family === family && face.status === "loaded")
          }),
        ).toBe(true)
      }
    } finally {
      release()
    }
  })
}

test("Try again after an export drew a failed font in the fallback loads that font again once it answers", async ({
  page,
  context,
  stack,
}) => {
  await recordPrints(page)
  await quickWaits(page, servedRetryWaits)
  const deck = await montserratDeck(page, context, stack)
  let failing = true
  await page.route(
    (url) => url.pathname === fontRoutes.family.path && url.searchParams.get("family") === "Montserrat",
    (route) => (failing ? route.fulfill({ status: 503 }) : route.continue()),
  )
  await page.goto(deck, { waitUntil: "domcontentloaded" })
  await expect(page.locator("[data-editor-ready]")).toBeVisible()
  await openExport(page)
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  await expect.poll(() => printTitles(page), { timeout: 20_000 }).toHaveLength(1)
  const printedRun = printPages(page).locator('[data-node="t:7"] [data-run]')
  await expect(printedRun).toHaveCSS("font-family", /airdesign-face-.*family%3DGeist%26/)
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(page.getByText(exportFileCopy.deck.fontsFailed)).toBeVisible()
  failing = false
  await page.getByRole("button", { name: exportCopy.tryAgain }).click()
  await expect.poll(() => printTitles(page), { timeout: 20_000 }).toHaveLength(2)
  await expect(printedRun).toHaveCSS("font-family", /airdesign-face-.*family%3DMontserrat%26/)
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(page.getByText(exportFileCopy.deck.fontsFailed)).toHaveCount(0)
  await expect(page.locator('[data-slide-box] [data-node="t:7"] [data-run]')).toHaveCSS(
    "font-family",
    /airdesign-face-.*family%3DMontserrat%26/,
  )
})
