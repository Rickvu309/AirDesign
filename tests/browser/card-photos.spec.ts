import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { forward, signInBrowser, test } from "./api-stack"
import { landOffScreen, spot } from "./editor-deck"

type Stack = Parameters<typeof forward>[1]

async function photoFile(page: Page, stack: Stack) {
  const { deckRoutes, doomRoutes, mediaViewPath, photoViewPath } = await import("../../packages/catalog/src/index.ts")
  const cookie = await stack.signIn()
  await signInBrowser(page.context(), cookie)
  await forward(page, stack)
  const deck = `photo-${createHash("sha256").update(cookie).digest("hex").slice(0, 8)}`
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
  return {
    small: photoViewPath(deck, sha256, "small"),
    original: mediaViewPath(deck, sha256),
    shown: () =>
      page
        .locator(`[data-deck="${deck}"] [data-deck-thumbnail] [data-paint="image"]`)
        .evaluate((layer) => getComputedStyle(layer).backgroundImage.slice(5, -2).replace(location.origin, "")),
  }
}

const isPhoto = (url: URL) => url.pathname === "/decks/media/view"

test("a file card on Home and in All files shows its photo from the small copy, and never asks for the original", async ({
  page,
  stack,
}) => {
  const { small, shown } = await photoFile(page, stack)
  const asked: string[] = []
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (isPhoto(url)) asked.push(`${url.pathname}${url.search}`)
  })
  const answered = page.waitForResponse((answer) => isPhoto(new URL(answer.url())))
  await page.goto("/")
  await expect.poll(shown).toBe(small)
  expect((await answered).status()).toBe(200)
  await page.goto("/all")
  await expect.poll(shown).toBe(small)
  expect(new Set(asked)).toEqual(new Set([small]))
})

test("a file card shows the original photo when the server has no small copy to give", async ({ page, stack }) => {
  const { original, shown } = await photoFile(page, stack)
  await page.route(
    (url) => isPhoto(url) && url.searchParams.has("size"),
    (route) => route.fulfill({ status: 404 }),
  )
  await page.goto("/")
  await expect.poll(shown).toBe(original)
})

test("a file card shows its slide when the fonts land after the letter has taken its place", async ({
  page,
  stack,
}) => {
  const { small, shown } = await photoFile(page, stack)
  let land = () => {}
  const landed = new Promise<void>((resolve) => (land = resolve))
  await page.route(
    (url) => url.pathname === "/fonts/file",
    async (route) => {
      await landed
      await route.fallback()
    },
  )
  await page.goto("/")
  await expect(page.locator("[data-deck] [data-deck-initial]")).toBeVisible()
  land()
  await expect.poll(shown).toBe(small)
})
