import { type BrowserContext, expect, type Page } from "@playwright/test"
import { templateCopy } from "../../apps/web/src/copy/template-copy"
import { signInBrowser, type Stack, test } from "./api-stack"
import { newDeck, openPageFile } from "./editor-deck"
import { dialog, shareButton } from "./export-pdf-controls"

const words = templateCopy.closedLink

const files = {
  deck: async (page: Page, context: BrowserContext, stack: Stack) => {
    const made = await newDeck(page, context, stack)
    await page.goto(`/s/${made.deck}`)
    return made
  },
  poster: (page: Page, context: BrowserContext, stack: Stack) => openPageFile(page, context, stack, "poster"),
}

for (const [kind, open] of Object.entries(files))
  test(`a copied link to a private ${kind} says who can open it, and opens it to viewers only on request`, async ({
    page,
    context,
    stack,
  }) => {
    const { doomRoutes, shareRoutes } = await import("../../packages/catalog/src/index.ts")
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    const { deck, cookie } = await open(page, context, stack)
    const stranger = await stack.signIn()
    const opens = async () => (await stack.post(doomRoutes.open.path, { deck }, stranger)).json.ok
    const link = async () => (await stack.post(shareRoutes.people.path, { deck }, cookie)).json.link
    await stack.post(shareRoutes.link.path, { deck, access: "restricted", role: "can-edit" }, cookie)

    await shareButton(page).click()
    await dialog(page).getByRole("button", { name: templateCopy.copyLink, exact: true }).click()
    const told = dialog(page).getByRole("status")
    await expect(told).toContainText(words.invited)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(deck)
    expect(await opens()).toBe(false)

    await told.getByRole("button", { name: words.offer }).dblclick({ delay: 60 })
    await expect(told).toContainText(words.viewed)
    await expect(told.getByRole("button")).toHaveCount(0)
    expect(await opens()).toBe(true)
    expect(await link()).toEqual({ access: "everyone", role: "can-view" })

    await dialog(page).getByRole("radio", { name: templateCopy.deckAccessLabels.restricted }).click()
    await expect(told).toBeEmpty()
    await expect.poll(opens).toBe(false)

    await stack.post(shareRoutes.share.path, { deck, email: await stack.emailOf(stranger), role: "can-edit" }, cookie)
    await signInBrowser(context, stranger)
    await page.reload()
    await shareButton(page).click()
    await dialog(page).getByRole("button", { name: templateCopy.copyLink, exact: true }).click()
    await expect(told).toContainText(words.invited)
    await expect(told.getByRole("button")).toHaveCount(0)
  })
