import { expect, type Browser, type Page } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { slideListCopy, slideMenuCopy } from "../../apps/web/src/copy/slide-list-copy"
import { slideViewCopy } from "../../apps/web/src/copy/slide-view-copy"
import { templateCopy, templateFileCopy } from "../../apps/web/src/copy/template-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { openEditor } from "./editor-deck"
import { dialog, shareButton } from "./export-pdf-controls"

test.use({ viewport: { width: 1600, height: 1000 } })

const catalog = () => import("../../packages/catalog/src/index.ts")

type Visitor = { readonly page: Page; readonly cookie: string; readonly email: string; readonly heard: string[] }

async function visitor(browser: Browser, stack: Stack, baseURL: string | undefined): Promise<Visitor> {
  const context = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    viewport: { width: 1600, height: 1000 },
  })
  const cookie = await stack.signIn()
  await signInBrowser(context, cookie)
  const page = await context.newPage()
  await forward(page, stack)
  const heard: string[] = []
  page.on("response", async (response) => {
    const { pathname } = new URL(response.url())
    if (pathname.startsWith("/decks/share/") || pathname.startsWith("/templates/"))
      heard.push(await response.text().catch(() => ""))
  })
  return { page, cookie, email: await stack.emailOf(cookie), heard }
}

async function openShare(page: Page): Promise<void> {
  await shareButton(page).click()
  await expect(dialog(page)).toHaveAttribute("data-share-dialog", "share")
  await expect(dialog(page).locator('[data-access-option="restricted"]')).toBeVisible()
}

async function invite(page: Page, email: string): Promise<void> {
  await dialog(page).getByRole("textbox", { name: templateCopy.invitePlaceholder }).fill(email)
  await dialog(page).getByRole("button", { name: templateCopy.invite, exact: true }).click()
  await expect(dialog(page).getByText(email)).toBeVisible()
}

async function viewOnly(page: Page): Promise<void> {
  await expect(page.locator("[data-viewed-slide]")).toBeVisible()
  await expect(page.locator("[data-view-only]")).toHaveText(templateCopy.viewOnly)
  await expect(page.getByRole("application")).toHaveCount(0)
  await expect(page.locator("[data-aira-panel]")).toHaveCount(0)
  await expect(page.getByRole("button", { name: slideListCopy.deck.addSlide })).toHaveCount(0)
  await expect(page.locator("[data-notes-bar]")).toHaveCount(0)
  await expect(page.locator("[data-zoom-readout]")).toHaveCount(0)
}

async function editable(page: Page): Promise<void> {
  await expect(page.locator("[data-editor-ready]")).toBeVisible()
  await expect(page.locator("[data-view-only]")).toHaveCount(0)
}

test("a deck shared by email opens read-only for Can view and editable for Can edit", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const { shareRoutes, doomRoutes } = await catalog()
  const owner = await openEditor(page, context, stack)
  const viewer = await visitor(browser, stack, baseURL)
  const editor = await visitor(browser, stack, baseURL)

  await openShare(page)
  await invite(page, viewer.email)
  await dialog(page)
    .getByRole("combobox", { name: templateCopy.permissionFor("Person") })
    .first()
    .click()
  await page.getByRole("option", { name: templateCopy.canViewRole, exact: true }).click()
  await invite(page, editor.email)
  await expect
    .poll(async () => (await stack.post(shareRoutes.people.path, { deck: owner.deck }, owner.cookie)).json.people)
    .toEqual([
      expect.objectContaining({ role: "owner" }),
      expect.objectContaining({ role: "can-view", email: viewer.email }),
      expect.objectContaining({ role: "can-edit", email: editor.email }),
    ])

  await viewer.page.goto(`/s/${owner.deck}`)
  await viewOnly(viewer.page)
  await openShare(viewer.page)
  await expect(dialog(viewer.page).getByRole("textbox", { name: templateCopy.invitePlaceholder })).toHaveCount(0)
  await expect(dialog(viewer.page)).not.toContainText("@")
  await dialog(viewer.page).getByRole("tab", { name: templateCopy.exportTab }).click()
  await expect(dialog(viewer.page).getByRole("button", { name: exportCopy.action, exact: true })).toBeEnabled()
  const refused = await stack.post(
    doomRoutes.edit.path,
    { deck: owner.deck, edit: { once: "viewer-edit", author: { kind: "person", id: "tab" }, writes: [] } },
    viewer.cookie,
  )
  expect(refused.json).toMatchObject({ ok: false })

  await editor.page.goto(`/s/${owner.deck}`)
  await editable(editor.page)
  await editor.page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  await expect(viewer.page.locator("[data-slide-entry]")).toHaveCount(2)

  const emails = [viewer.email, editor.email, await stack.emailOf(owner.cookie)]
  expect(viewer.heard.length + editor.heard.length).toBeGreaterThan(0)
  for (const heard of [...viewer.heard, ...editor.heard]) for (const email of emails) expect(heard).not.toContain(email)
})

test("a deck shared by link opens at the link's role for any signed-in account", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  const stranger = await visitor(browser, stack, baseURL)
  await stranger.page.goto(`/s/${owner.deck}`)
  await expect(stranger.page.locator('[data-not-found="deck"]')).toBeVisible()

  await openShare(page)
  await dialog(page).locator('[data-access-option="everyone"]').click()
  await expect(dialog(page).getByRole("combobox", { name: templateCopy.linkPermission })).toContainText(
    templateCopy.canViewRole,
  )
  await stranger.page.goto(`/s/${owner.deck}`)
  await viewOnly(stranger.page)

  await dialog(page).getByRole("combobox", { name: templateCopy.linkPermission }).click()
  await page.getByRole("option", { name: templateCopy.canEditRole, exact: true }).click()
  await expect(dialog(page).getByRole("combobox", { name: templateCopy.linkPermission })).toContainText(
    templateCopy.canEditRole,
  )
  await stranger.page.reload()
  await editable(stranger.page)
})

test("a template moves from Restricted to Everyone to Community, and keeps edits private until Update", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const { templateRoutes } = await catalog()
  const owner = await openEditor(page, context, stack)
  const template = await stack.seedTemplate(owner.deck, owner.cookie, "Quarterly board pack")
  const stranger = await visitor(browser, stack, baseURL)
  const get = async () => (await stack.post(templateRoutes.get.path, { template }, stranger.cookie)).json
  const community = async () =>
    (
      (await stack.post(templateRoutes.list.path, { scope: "community" }, stranger.cookie)).json.templates as {
        template: string
      }[]
    ).map((each) => each.template)

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await openShare(page)
  await expect(dialog(page).locator("[data-access-option]")).toHaveCount(3)
  await expect(dialog(page)).toContainText(templateCopy.unpublishedChanges)
  await dialog(page).getByRole("button", { name: templateCopy.updatePublished }).click()
  await expect(dialog(page)).not.toContainText(templateCopy.unpublishedChanges)
  expect(await get()).toMatchObject({ ok: false, refusal: "missing" })

  await dialog(page).locator('[data-access-option="everyone"]').click()
  await expect.poll(async () => (await get()).ok).toBe(true)
  expect(await community()).not.toContain(template)

  await dialog(page).locator('[data-access-option="community"]').click()
  const listing = dialog(page).locator("[data-community-listing]")
  await expect(listing.getByRole("textbox", { name: templateCopy.communityPreviewLabel })).toHaveValue("")
  await listing.getByRole("textbox", { name: templateCopy.communityPreviewLabel }).fill("For quarterly board packs")
  await listing.getByRole("button", { name: templateCopy.addTag }).click()
  await listing.getByRole("textbox", { name: templateCopy.newTag }).fill("Board")
  await listing.getByRole("textbox", { name: templateCopy.newTag }).press("Enter")
  await dialog(page).getByRole("button", { name: templateCopy.publishTemplate, exact: true }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(community).toContain(template)
  const listed = await get()
  expect(listed).toMatchObject({
    template: { visibility: "community", description: "For quarterly board packs", tags: ["Board"], slideCount: 1 },
  })
  const publishedRev = (listed.template as { publishedRev: number }).publishedRev

  await page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  await openShare(page)
  await expect(dialog(page)).toContainText(templateCopy.unpublishedChanges)
  expect(await get()).toMatchObject({ template: { slideCount: 1, publishedRev } })
  await dialog(page).getByRole("button", { name: templateCopy.updatePublished }).click()
  await expect(dialog(page)).not.toContainText(templateCopy.unpublishedChanges)
  await expect.poll(async () => (await get()).template).toMatchObject({ slideCount: 2 })

  const ownerEmail = await stack.emailOf(owner.cookie)
  for (const answer of [JSON.stringify(await get()), JSON.stringify(await community()), ...stranger.heard])
    expect(answer).not.toContain(ownerEmail)
})

function editsFrom(page: Page): string[] {
  const sent: string[] = []
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/doom/edit") sent.push(request.url())
  })
  return sent
}

function holdCatchUp(page: Page) {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  void page.route("**/doom/since", async (route) => {
    if ((route.request().postDataJSON() as { wait?: boolean } | null)?.wait === true) await held
    await route.fallback()
  })
  return () => release()
}

async function sharedWith(stack: Stack, deck: string, owner: string, email: string, role: "can-view" | "can-edit") {
  const { shareRoutes } = await catalog()
  expect((await stack.post(shareRoutes.share.path, { deck, email, role }, owner)).json.ok).toBe(true)
}

test("a Can view person changes nothing through any key, paste, drop or menu", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  await page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  const viewer = await visitor(browser, stack, baseURL)
  await sharedWith(stack, owner.deck, owner.cookie, viewer.email, "can-view")
  const sent = editsFrom(viewer.page)
  await viewer.page.goto(`/s/${owner.deck}`)
  await viewOnly(viewer.page)
  const thumb = viewer.page.locator('[data-slide-entry="1"]')
  await thumb.click()
  for (const key of [
    slideMenuCopy.openKey,
    slideMenuCopy.deleteKey,
    "Backspace",
    "ControlOrMeta+d",
    "ControlOrMeta+z",
    "ControlOrMeta+Shift+z",
  ])
    await viewer.page.keyboard.press(key)
  await thumb.click({ button: "right" })
  await expect(viewer.page.getByRole("menuitem")).toHaveCount(0)
  await viewer.page.keyboard.press("Escape")
  await viewer.page.evaluate(() => {
    const pasted = new DataTransfer()
    pasted.setData("text/plain", "Pasted words")
    document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: pasted, bubbles: true }))
    const dropped = new DataTransfer()
    dropped.items.add(new File(["x"], "photo.png", { type: "image/png" }))
    const target = document.querySelector("[data-viewed-slide]")!
    target.dispatchEvent(new DragEvent("dragover", { dataTransfer: dropped, bubbles: true }))
    target.dispatchEvent(new DragEvent("drop", { dataTransfer: dropped, bubbles: true }))
  })
  await openShare(viewer.page)
  await expect(viewer.page.locator("[data-slide-entry]")).toHaveCount(2)
  expect(sent).toEqual([])
})

test("a mid-session downgrade drops the change, turns view-only and says so, and an upgrade gives editing back", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const { shareRoutes } = await catalog()
  const owner = await openEditor(page, context, stack)
  const editor = await visitor(browser, stack, baseURL)
  await sharedWith(stack, owner.deck, owner.cookie, editor.email, "can-edit")
  const release = holdCatchUp(editor.page)
  await editor.page.goto(`/s/${owner.deck}`)
  await editable(editor.page)
  await sharedWith(stack, owner.deck, owner.cookie, editor.email, "can-view")
  await editor.page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect(editor.page.getByText(templateFileCopy.deck.demoted)).toBeVisible()
  await expect(editor.page.locator("[data-view-only]")).toHaveText(templateCopy.viewOnly)
  await expect(editor.page.locator("[data-slide-entry]")).toHaveCount(1)
  release()
  await sharedWith(stack, owner.deck, owner.cookie, editor.email, "can-edit")
  await editable(editor.page)
  await editor.page.getByRole("button", { name: slideViewCopy.deck.gridView }).click()
  await expect(editor.page.locator("[data-grid-card]").first()).toBeVisible()
  await sharedWith(stack, owner.deck, owner.cookie, editor.email, "can-view")
  await expect(editor.page.locator("[data-viewed-slide]")).toBeVisible()
  await stack.post(shareRoutes.unshare.path, { deck: owner.deck, email: editor.email }, owner.cookie)
  await expect(editor.page.locator('[data-not-found="deck"]')).toBeVisible()
})

test("never gives the full editor before the server names the role, and keeps an owner editing a device copy", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  const viewer = await visitor(browser, stack, baseURL)
  await sharedWith(stack, owner.deck, owner.cookie, viewer.email, "can-view")
  await viewer.page.route("**/decks/share/people", () => new Promise(() => {}))
  await viewer.page.goto(`/s/${owner.deck}`)
  await viewOnly(viewer.page)
  const release = holdCatchUp(page)
  await page.reload()
  await editable(page)
  release()
})

test("Make template in Share copies the deck as a template, keeping original images when asked, and its pill opens Share", async ({
  page,
  context,
  stack,
}) => {
  const owner = await openEditor(page, context, stack)
  const asked: unknown[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/templates/make") asked.push(request.postDataJSON())
  })
  await openShare(page)
  await dialog(page).locator("[data-make-template-entry]").click()
  await dialog(page).getByRole("switch", { name: templateCopy.keepImagesLabel }).click()
  await dialog(page).getByRole("button", { name: templateCopy.makeTemplate, exact: true }).click()
  await expect.poll(() => new URL(page.url()).pathname).not.toBe(`/s/${owner.deck}`)
  expect(asked).toEqual([{ deck: owner.deck, keepImages: true }])
  await page.locator("[data-editor-ready]").waitFor()
  await page.locator("[data-template-badge]").click()
  await expect(dialog(page)).toHaveAttribute("data-share-dialog", "share")
  await expect(dialog(page).locator("[data-access-option]")).toHaveCount(3)
})
