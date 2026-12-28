import { expect, type Page } from "@playwright/test"
import { settingsCopy } from "../../apps/web/src/copy/settings-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { emptyFilm, opened } from "./film-editor-page"

const script = `insert({ kind: "shot", name: "Words", beats: 24, ground: "${filmGrounds[0]}" })`

const heldIn = (page: Page) =>
  page.evaluate(async () => {
    const films = "airdesign-films"
    const root = await navigator.storage.getDirectory()
    let pieces = 0
    for await (const [name, folder] of root.entries())
      if (name === films && folder instanceof FileSystemDirectoryHandle)
        for await (const _ of folder.keys()) pieces += 1
    if (!(await indexedDB.databases()).some(({ name }) => name === films)) return pieces
    const shelf = await new Promise<IDBDatabase>((resolve, reject) => {
      const asked = indexedDB.open(films)
      asked.onsuccess = () => resolve(asked.result)
      asked.onerror = () => reject(asked.error)
    })
    const kept = await new Promise<number>((resolve, reject) => {
      const asked = shelf.transaction("pieces").objectStore("pieces").count()
      asked.onsuccess = () => resolve(asked.result)
      asked.onerror = () => reject(asked.error)
    })
    shelf.close()
    return pieces + kept
  })

test("signing out clears the film pieces this browser kept, and a film in another tab leaves and keeps no more", async ({
  page,
  context,
  stack,
}) => {
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await context.route("**/sign-in?*", (route) => route.fulfill({ contentType: "text/html", body: "away" }))
  await page.goto(`/s/${deck}`)
  await opened(page)
  await expect.poll(() => heldIn(page), { timeout: 20_000 }).toBeGreaterThan(0)
  const other = await context.newPage()
  await other.route("**/account/profile", (route) =>
    route.fulfill({ json: { ok: true, account: { email: "person@example.com", name: "", format: "wide" } } }),
  )
  await other.route("**/sign-out", async (route) => {
    const headers = { ...(await route.request().allHeaders()), origin: stack.app }
    await route.fulfill({ response: await route.fetch({ url: `${stack.origin}/sign-out`, headers }) })
  })
  await other.goto("/settings/account")
  await other
    .locator("[data-settings-content]")
    .getByRole("button", { name: settingsCopy.signOut, exact: true })
    .click()
  await other.waitForURL("**/sign-in?*")
  await expect(page.locator("[data-film-ready]")).toHaveCount(0)
  await page.waitForLoadState()
  expect(await heldIn(other)).toBe(0)
})
