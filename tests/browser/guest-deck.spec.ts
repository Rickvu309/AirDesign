import { expect, type Browser, type Page } from "@playwright/test"
import { sharedDeckCopy } from "../../apps/web/src/copy/shared-deck-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { openEditor, savedSlides } from "./editor-deck"

const catalog = () => import("../../packages/catalog/src/index.ts")

async function signedOut(browser: Browser, stack: Stack, baseURL: string | undefined, width = 1440): Promise<Page> {
  const context = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    viewport: { width, height: width > 800 ? 900 : 844 },
  })
  const page = await context.newPage()
  await forward(page, stack)
  return page
}

async function ownerOf(visitor: Page, deck: string): Promise<string | null> {
  const { guestFoldPath, formatHeaders } = await catalog()
  const answer = await visitor.evaluate(async ({ path, headers }) => (await fetch(path, { headers })).json(), {
    path: guestFoldPath(deck),
    headers: formatHeaders,
  })
  return (answer as { owner: string | null }).owner
}

async function linked(stack: Stack, deck: string, cookie: string, access: "everyone" | "restricted", role: string) {
  const { shareRoutes } = await catalog()
  expect((await stack.post(shareRoutes.link.path, { deck, access, role }, cookie)).json).toMatchObject({ ok: true })
}

test("a signed-out guest views an edit link's slides, then edits after signing in", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  await page.getByRole("button", { name: slideListCopy.addSlide }).click()
  await expect.poll(async () => (await savedSlides(stack, owner)).length).toBe(2)
  await linked(stack, owner.deck, owner.cookie, "everyone", "can-edit")
  const visitor = await signedOut(browser, stack, baseURL)

  await visitor.goto(`/s/${owner.deck}`)
  const shown = visitor.locator('[data-present-page="stage"]')
  await expect(shown).toBeVisible()
  await expect(shown.getByRole("heading", { level: 1 })).not.toBeEmpty()
  await expect(shown).toContainText(sharedDeckCopy.sharedToEdit(await ownerOf(visitor, owner.deck)))
  await expect(visitor.locator("[data-slide-box], [data-editor-ready]")).toHaveCount(0)
  const position = visitor.locator("[data-shared-position]")
  await expect(position).toHaveText(sharedDeckCopy.counter(1, 2))
  await visitor.keyboard.press("ArrowRight")
  await expect(position).toHaveText(sharedDeckCopy.counter(2, 2))
  await expect(visitor.getByRole("link", { name: sharedDeckCopy.signIn, exact: true })).toHaveAttribute(
    "href",
    new RegExp(`\\?next=${encodeURIComponent(`/s/${owner.deck}`)}$`),
  )

  await signInBrowser(visitor.context(), await stack.signIn())
  await visitor.goto(`/s/${owner.deck}`)
  await expect(visitor.locator("[data-editor-ready]")).toBeVisible()
  await expect(visitor.locator("[data-view-only]")).toHaveCount(0)
})

test("a signed-out guest gets only a sign-in ask for a private deck, and a view link's slides on a phone", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  for (const width of [1440, 390]) {
    const visitor = await signedOut(browser, stack, baseURL, width)
    await visitor.goto(`/s/${owner.deck}`)
    await expect(visitor.locator('[data-guest-page="closed"]')).toBeVisible()
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(sharedDeckCopy.closedTitle)
    await expect(visitor.locator("[data-shared-position]")).toHaveCount(0)
  }
  await linked(stack, owner.deck, owner.cookie, "everyone", "can-view")
  const phone = await signedOut(browser, stack, baseURL, 390)
  await phone.goto(`/s/${owner.deck}`)
  await expect(phone.locator("[data-shared-position]")).toHaveText(sharedDeckCopy.counter(1, 1))
  const named = await ownerOf(phone, owner.deck)
  const stage = phone.locator('[data-present-page="stage"]')
  await expect(stage).not.toContainText(sharedDeckCopy.sharedToEdit(named))
  if (named !== null) await expect(stage).toContainText(sharedDeckCopy.sharedBy(named))
  await expect(phone.getByRole("link", { name: sharedDeckCopy.signIn, exact: true })).toBeVisible()
})
