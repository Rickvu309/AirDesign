import { expect, type Page } from "@playwright/test"
import { allowNeedsMove } from "../../apps/web/src/copy/connect-copy"
import { connectChoices } from "../../apps/web/src/copy/connect-agent-copy"
import { test } from "./deck-test"

test.use({ reducedMotion: "reduce" })

const redirectUri = "https://client.example/callback"
const approved = `${redirectUri}?code=approved`
const authorizePath = `/oauth/authorize?${new URLSearchParams({
  response_type: "code",
  client_id: "client-id",
  redirect_uri: redirectUri,
  code_challenge: "challenge",
  code_challenge_method: "S256",
  state: "state",
})}`

async function openConsent(page: Page) {
  const { accountRoutes } = await import("../../packages/catalog/src/index.ts")
  const screen = connectChoices[0]?.id
  await page.route("**/oauth/client", async (route) => {
    await route.fulfill({ json: { ok: true, screen, redirect_host: "client.example" } })
  })
  await page.route(`**${accountRoutes.profile.path}`, async (route) => {
    await route.fulfill({ json: { ok: true, account: { email: "account@example.com", name: null } } })
  })
  const approvals = { posts: 0 }
  await page.route("**/oauth/approve", async (route) => {
    approvals.posts += 1
    await route.fulfill({ json: { ok: true, redirect: approved } })
  })
  await page.route("https://client.example/**", async (route) => {
    await route.fulfill({ body: "returned" })
  })
  await page.goto(authorizePath)
  const allow = page.getByRole("button", { name: "Allow", exact: true })
  await expect(allow).toBeVisible()
  return { allow, approvals }
}

async function cameForward(page: Page) {
  await page.evaluate(() => {
    for (const state of ["prerender", "visible"]) {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
      document.dispatchEvent(new Event("visibilitychange"))
    }
  })
}

test("a double-click as the window comes forward, or a click that never moved, approves nothing", async ({ page }) => {
  const { allow, approvals } = await openConsent(page)
  await expect(allow).not.toHaveAttribute("aria-disabled", "true")
  await allow.hover()
  const box = await allow.boundingBox()
  if (box === null) throw new Error("Allow has no box")
  await cameForward(page)
  await expect(allow).toHaveAttribute("aria-disabled", "true")
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
  await expect(allow).not.toHaveAttribute("aria-disabled", "true")
  await page.mouse.down()
  await page.mouse.up()
  await expect(page).toHaveURL(/\/oauth\/authorize/)
  expect(approvals.posts).toBe(0)
  await expect(page.getByText(allowNeedsMove)).toBeVisible()
  await page.mouse.move(box.x - 24, box.y - 24)
  await allow.click()
  await expect(page).toHaveURL(approved)
  expect(approvals.posts).toBe(1)
})

test("a keyboard Allow approves once the window has settled", async ({ page }) => {
  const { allow, approvals } = await openConsent(page)
  await expect(allow).not.toHaveAttribute("aria-disabled", "true")
  await allow.focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(approved)
  expect(approvals.posts).toBe(1)
})

test("a screen reader's Allow approves once the window has settled, with no pointer move or key press", async ({
  page,
}) => {
  const { allow, approvals } = await openConsent(page)
  await expect(allow).not.toHaveAttribute("aria-disabled", "true")
  await allow.evaluate((element) => {
    if (element instanceof HTMLElement) element.click()
  })
  await expect(page).toHaveURL(approved)
  expect(approvals.posts).toBe(1)
})

test("Allow can be clicked twice but posts once", async ({ page }) => {
  const { allow, approvals } = await openConsent(page)
  await expect(allow).not.toHaveAttribute("aria-disabled", "true")
  await allow.hover()
  await allow.evaluate((element) => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
  await expect(page).toHaveURL(approved)
  expect(approvals.posts).toBe(1)
})
