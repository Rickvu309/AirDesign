import { expect, type Page } from "@playwright/test"
import { homeCopy, pageSizeWords, productWords } from "../../apps/web/src/copy/home-copy.ts"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { forward, signInBrowser, test } from "./api-stack"

test.use({ viewport: { width: 1600, height: 1000 }, locale: "en-US" })

const words = "A board update on Q3 revenue, numbers first"

test("describing a deck on the Aira page makes a deck and sends the words to Aira once, and a reload does not send them again", async ({
  page,
  context,
  stack,
}) => {
  await signInBrowser(context, await stack.signIn())
  const called = await forward(page, stack)
  stack.aira({ name: "turn.sse" })
  await page.goto("/aira")
  const box = page.getByRole("textbox", { name: productCopy.describeDeck })
  await box.fill(words)
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/s\/[A-Za-z0-9_-]{1,64}(\?node-id=.*)?$/)
  await page.locator("[data-editor-ready]").waitFor()
  expect(page.url()).not.toContain("Q3")
  const log = page.locator("[data-editor-panel]").getByRole("log")
  await expect(log.getByText(words, { exact: true })).toBeVisible()
  await expect(log.getByText("Lead with the claim. Then show the evidence.", { exact: true })).toBeVisible()
  const sent = () => called.filter((path) => path === "/aira/turn").length
  const first = sent()
  expect(first).toBe(1)

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(log.getByText(words, { exact: true })).toHaveCount(1)
  expect(sent()).toBe(first)
})

test("the Aira page shows what the words will make, and a person's own choice wins over the words", async ({
  page,
  context,
  stack,
}) => {
  await signInBrowser(context, await stack.signIn())
  await forward(page, stack)
  stack.aira({ name: "turn.sse" })
  await page.goto("/aira")
  const box = page.getByRole("textbox", { name: productCopy.describeDeck })
  const makes = (name: string) => page.getByRole("button", { name: homeCopy.makes(name), exact: true })
  const poster = homeCopy.pageOf(pageSizeWords.poster.name)
  const square = homeCopy.pageOf(pageSizeWords.square.name)
  await expect(makes(productWords.deck.mark)).toBeVisible()
  await box.fill("A poster for the spring fair")
  await makes(poster).click()
  await page.getByRole("menuitemradio", { name: productWords.deck.mark, exact: true }).click()
  await box.fill("A flyer for the spring fair")
  await makes(productWords.deck.mark).click()
  await page.getByRole("menuitemradio", { name: pageSizeWords.square.name }).click()
  await expect(makes(square)).toBeVisible()
  const asked = page.waitForRequest("**/doom/create")
  await box.press("Enter")
  expect((await asked).postDataJSON()).toMatchObject({ format: "square" })
  await page.locator("[data-editor-ready]").waitFor()
  const log = page.locator("[data-editor-panel]").getByRole("log")
  await expect(log.getByText("A flyer for the spring fair")).toBeVisible()
  await expect(log.getByText(homeCopy.chose.page)).toBeVisible()
})

test("a new page the network dropped is made on Try again, once, in the size asked for, and Home can still drop it", async ({
  page,
  context,
  stack,
}) => {
  await signInBrowser(context, await stack.signIn())
  await forward(page, stack)
  const asked: unknown[] = []
  await page.route("**/doom/create", async (route) => {
    asked.push(route.request().postDataJSON())
    await (asked.length === 1 ? route.abort() : route.fallback())
  })
  await page.goto("/")
  await page.getByRole("button", { name: homeCopy.newFile, exact: true }).click()
  await page.getByRole("menuitem", { name: homeCopy.kinds.page, exact: true }).click()
  await page.getByRole("menuitem", { name: pageSizeWords.story.name }).click()
  await expect(page.getByRole("heading", { name: productCopy.deckFullTitle })).toBeVisible()
  const made = page.waitForResponse("**/doom/create")
  await page.getByRole("button", { name: productCopy.payTryAgain }).click()
  expect(await (await made).json()).toMatchObject({ ok: true, rev: 1 })
  await page.locator("[data-editor-ready]").waitFor()
  expect(asked).toEqual([asked[0], asked[0]])
  expect(asked[0]).toMatchObject({ format: "story" })
  expect(await listed(page)).toBe(1)
})

function holdCreate(page: Page) {
  let release = () => {}
  const held = new Promise<void>((done) => {
    release = done
  })
  let body: string | null = null
  const seen = page.route("**/doom/create", async (route) => {
    body = route.request().postData()
    await held
    await route.abort().catch(() => undefined)
  })
  return { release, seen, posted: () => body }
}

const listed = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/decks/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    })
    const body = (await response.json()) as { decks?: unknown[]; trash?: unknown[] }
    return (body.decks?.length ?? 0) + (body.trash?.length ?? 0)
  })

test("pressing Back while the deck opens puts the words back and leaves no blank deck", async ({
  page,
  context,
  stack,
}) => {
  const cookie = await stack.signIn()
  await signInBrowser(context, cookie)
  await forward(page, stack)
  const hold = holdCreate(page)
  await hold.seen
  try {
    await page.goto("/aira")
    const box = page.getByRole("textbox", { name: productCopy.describeDeck })
    await box.fill(words)
    const asked = page.waitForRequest("**/doom/create")
    await page.keyboard.press("Enter")
    await asked
    await expect(page.getByText(homeCopy.making)).toBeVisible()
    await page.goBack()
    await expect(box).toHaveValue(words)
    await expect(page.locator("[data-loading]")).toHaveCount(0)
    await expect(page.getByRole("heading", { name: productCopy.blankDeck, exact: true })).toHaveCount(0)
  } finally {
    hold.release()
  }
  const raw = hold.posted()
  if (raw === null) throw new Error("the deck was never asked for")
  expect((await stack.post("/doom/create", JSON.parse(raw) as { deck: string }, cookie)).json).toMatchObject({
    ok: true,
  })
  await expect.poll(() => listed(page)).toBe(1)
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect.poll(() => listed(page)).toBe(0)
  await expect(page.getByRole("heading", { name: productCopy.blankDeck, exact: true })).toHaveCount(0)
  await expect(page.getByRole("textbox", { name: productCopy.describeDeck })).toHaveValue(words)
})
