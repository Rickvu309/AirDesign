import { createHash } from "node:crypto"
import { expect, type Page } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { presentCopy } from "../../apps/web/src/copy/present-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { landOffScreen, savedSlides, serveOriginals, spot } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"

const smallSide = 512
const drawings = ["teal", "orange", "purple", "crimson"].map((color) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="${color}"/></svg>`,
  ),
)

const widthsIn = (page: Page, place: string) =>
  page.locator(`${place} [data-paint="image"]`).evaluateAll((layers) =>
    Promise.all(
      layers.map(async (layer) => {
        const picture = new Image()
        picture.src = getComputedStyle(layer).backgroundImage.slice(5, -2)
        await picture.decode().catch(() => undefined)
        return picture.naturalWidth
      }),
    ),
  )

async function openDrawn(page: Page, stack: Stack) {
  const { deckRoutes, doomRoutes, mediaViewRoute } = await import("../../packages/catalog/src/index.ts")
  const cookie = await stack.signIn()
  const deck = `drawn-${createHash("sha256").update(cookie).digest("hex").slice(0, 8)}`
  expect((await stack.post(doomRoutes.create.path, { deck }, cookie)).status).toBe(200)
  const script = drawings.slice(1).map(() => 'insert({ kind: "slide" })')
  await stack.toolBlocks("airdesign_execute", { deck, script: script.join("\n") }, cookie)
  const slides = await savedSlides(stack, { deck, cookie })
  const hashes: string[] = []
  for (const [at, bytes] of drawings.entries()) {
    const sha256 = createHash("sha256").update(bytes).digest("hex")
    const asked = { deck, bytes: bytes.length, sha256 }
    const signed = (await stack.post(deckRoutes.mediaUpload.path, asked, cookie)).json as {
      readonly url: string
      readonly headers: Record<string, string>
    }
    stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
    const props = { box: spot(160, 200, 800, 800), fills: [{ kind: "image", asset: sha256, fit: "fill" }] }
    const slide = slides[at]!
    await landOffScreen(stack, { deck, cookie, slide, page }, [
      { id: `p:${String(at)}`, type: "shape", parent: slide, props },
    ])
    hashes.push(sha256)
  }
  await signInBrowser(page.context(), cookie)
  await forward(page, stack)
  await serveOriginals(page, stack.originals)
  await recordPrints(page)
  const large = { asked: [] as number[], landed: new Set<number>(), lost: false }
  await page.route(
    (url) => url.pathname === mediaViewRoute.path && !url.searchParams.has("size"),
    async (route) => {
      const at = hashes.indexOf(new URL(route.request().url()).searchParams.get("sha256") ?? "")
      large.asked.push(at)
      if (at === 3 && large.lost) await route.fulfill({ status: 503 })
      else await route.fallback()
    },
  )
  page.on("requestfinished", (request) => {
    const url = new URL(request.url())
    if (url.pathname === mediaViewRoute.path && !url.searchParams.has("size"))
      large.landed.add(hashes.indexOf(url.searchParams.get("sha256") ?? ""))
  })
  return { deck, large }
}

async function printAll(page: Page): Promise<void> {
  await openExport(page)
  await dialog(page).getByRole("radio", { name: "PDF", exact: true }).click()
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
}

async function expectPrintedLarge(page: Page): Promise<void> {
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  const printed = await widthsIn(page, "[data-print-sheet]")
  expect(printed).toHaveLength(drawings.length)
  expect(Math.min(...printed)).toBeGreaterThan(smallSide)
}

const openWidth = (page: Page, place: string) => async () => (await widthsIn(page, place))[0]

test("a deck's large drawings load in slide order behind small thumbnails, and an export waits for all of them", async ({
  page,
  stack,
}) => {
  const { deck, large } = await openDrawn(page, stack)
  large.lost = true
  await page.goto(`/s/${deck}`)
  await expect.poll(openWidth(page, "[data-slide-box]")).toBeGreaterThan(smallSide)
  await expect.poll(() => large.asked).toEqual([0, 1, 2, 3])
  await expect.poll(() => widthsIn(page, "[data-slide-thumb]")).toEqual(drawings.map(() => smallSide))

  await printAll(page)
  await expect(page.getByText(exportCopy.drawingsMissing)).toBeVisible()
  expect(await printTitles(page)).toEqual([])

  large.lost = false
  await page.getByRole("button", { name: exportCopy.tryAgain }).click()
  await expectPrintedLarge(page)
})

test("a deck opened online shows its large drawings in Present and prints them once the connection is gone", async ({
  page,
  stack,
}) => {
  const { deck, large } = await openDrawn(page, stack)
  await page.goto(`/s/${deck}`)
  await expect.poll(() => large.landed.size).toBe(drawings.length)
  await page.route("**", (route) => route.abort("internetdisconnected"))
  await page.context().setOffline(true)

  await page.getByRole("button", { name: presentCopy.present, exact: true }).first().click()
  for (const at of drawings.keys()) {
    if (at > 0) await page.keyboard.press("ArrowRight")
    await expect(page.locator(`[data-present-slide] [data-node="p:${String(at)}"]`).first()).toBeVisible()
    await expect.poll(openWidth(page, `[data-present-slide] [data-node="p:${String(at)}"]`)).toBeGreaterThan(smallSide)
  }
  await page.keyboard.press("Escape")
  await printAll(page)
  await expectPrintedLarge(page)
})
