import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { forward, signInBrowser, test } from "./api-stack"
import { landOffScreen, serveOriginals, spot } from "./editor-deck"
import { dialog, openExport } from "./export-pdf-controls"

const widthOn = (page: Page, place: string) =>
  page
    .locator(`${place} [data-node="p:1"] [data-paint="image"]`)
    .first()
    .evaluate(async (layer) => {
      const picture = new Image()
      picture.src = getComputedStyle(layer).backgroundImage.slice(5, -2)
      await picture.decode()
      return picture.naturalWidth
    })
    .catch(() => 0)

test("a photo opens as its small copy while the original loads, and an export never saves that copy", async ({
  page,
  stack,
}) => {
  const { deckRoutes, doomRoutes, photoSizes } = await import("../../packages/catalog/src/index.ts")
  const cookie = await stack.signIn()
  await signInBrowser(page.context(), cookie)
  await forward(page, stack)
  await serveOriginals(page, stack.originals)
  const deck = `small-${createHash("sha256").update(cookie).digest("hex").slice(0, 8)}`
  expect((await stack.post(doomRoutes.create.path, { deck }, cookie)).status).toBe(200)
  const bytes = await readFile("tests/browser/fixtures/rock-breakwater.jpg")
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: bytes.length, sha256 }, cookie))
    .json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
  const fills = [{ kind: "image", asset: sha256, fit: "fill" }]
  await landOffScreen(stack, { deck, cookie, slide: "s:3", page }, [
    { id: "p:1", type: "shape", parent: "s:3", props: { box: spot(160, 400, 500, 500), fills } },
  ])
  let land = () => {}
  const landed = new Promise<void>((resolve) => (land = resolve))
  await page.route(
    (url) => url.pathname === deckRoutes.media.path,
    async (route) => {
      await landed
      await route.fallback()
    },
  )
  await page.goto(`/s/${deck}`)
  for (const place of ["[data-slide-box]", "[data-slide-thumb]"])
    await expect.poll(() => widthOn(page, place)).toBe(photoSizes.small.width)

  await openExport(page)
  await dialog(page).getByRole("radio", { name: "PNG", exact: true }).click()
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  await expect(page.getByText(productCopy.exportFailed)).toBeVisible()

  land()
  await expect.poll(() => widthOn(page, "[data-slide-box]")).toBeGreaterThan(photoSizes.small.width)
})
