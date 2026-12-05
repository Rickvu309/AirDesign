import { expect, type Browser, type Page } from "@playwright/test"
import { shareGateCopy } from "../../apps/web/src/copy/share-gate-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { openEditor } from "./editor-deck"

const catalog = () => import("../../packages/catalog/src/index.ts")

async function signedOut(browser: Browser, stack: Stack, baseURL: string | undefined, width = 1600): Promise<Page> {
  const context = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    viewport: { width, height: width > 800 ? 1000 : 844 },
  })
  const page = await context.newPage()
  await forward(page, stack)
  return page
}

async function linked(stack: Stack, deck: string, cookie: string, access: "everyone" | "restricted") {
  const { shareRoutes } = await catalog()
  const answer = await stack.post(shareRoutes.link.path, { deck, access, role: "can-edit" }, cookie)
  expect(answer.json).toMatchObject({ ok: true })
}

test("a signed-out visitor on an edit link sees the deck's sign-up gate, then edits after signing in", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  await linked(stack, owner.deck, owner.cookie, "everyone")
  const visitor = await signedOut(browser, stack, baseURL)

  await visitor.goto(`/s/${owner.deck}`)
  const gate = visitor.locator('[data-share-gate="can-edit"]')
  await expect(gate).toBeVisible()
  await expect(gate.getByRole("heading", { level: 1 })).not.toBeEmpty()
  await expect(gate).toContainText(shareGateCopy.toEdit)
  const next = `next=${encodeURIComponent(`/s/${owner.deck}`)}`
  await expect(gate.getByRole("link", { name: shareGateCopy.signUp, exact: true })).toHaveAttribute(
    "href",
    new RegExp(`\\?${next}$`),
  )
  await expect(gate.getByRole("link", { name: shareGateCopy.logIn, exact: true })).toHaveAttribute(
    "href",
    new RegExp(`\\?${next}$`),
  )

  await signInBrowser(visitor.context(), await stack.signIn())
  await visitor.goto(`/s/${owner.deck}`)
  await expect(visitor.locator("[data-editor-ready]")).toBeVisible()
  await expect(visitor.locator("[data-view-only]")).toHaveCount(0)
})

test("a signed-out visitor on a private deck sees only a sign-in ask, on a phone too", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  for (const width of [1600, 390]) {
    const visitor = await signedOut(browser, stack, baseURL, width)
    await visitor.goto(`/s/${owner.deck}`)
    await expect(visitor.locator('[data-share-gate="closed"]')).toBeVisible()
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(shareGateCopy.closedTitle)
    await expect(visitor.getByRole("link", { name: shareGateCopy.signUp })).toHaveCount(0)
  }
  await linked(stack, owner.deck, owner.cookie, "everyone")
  const phone = await signedOut(browser, stack, baseURL, 390)
  await phone.goto(`/s/${owner.deck}`)
  await expect(phone.locator('[data-share-gate="can-edit"]')).toBeVisible()
})
