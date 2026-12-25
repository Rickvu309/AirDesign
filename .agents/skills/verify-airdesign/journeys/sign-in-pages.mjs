import { setTimeout as delay } from "node:timers/promises"
import { productCopy, accountCopy } from "../bin/product-copy.mjs"
import { expect } from "@playwright/test"
import signUpName from "../look/states/sign-up-name.mjs"
import { leaveShow } from "./first-show.mjs"

const phone = { width: 390, height: 844 }
const desktop = { width: 1470, height: 923 }

async function codeEntry(page) {
  await expect(page.locator("[data-code-box][data-active]")).toHaveCount(1)
  return page.getByLabel("Or enter the 6-digit code")
}

async function askForEmail(page, siteOrigin, address) {
  await page.goto(`${siteOrigin}/sign-in`)
  await page.getByLabel("Email").fill(address)
  await page.getByRole("button", { name: "Continue with email" }).click()
  await expect(page).toHaveURL(`${siteOrigin}/sign-in/check`)
}

async function sitePages(kit, size, address) {
  const narrow = size.width < 500
  const { page, siteOrigin, capture } = kit
  await page.setViewportSize(size)
  await page.goto(`${siteOrigin}/sign-in`)
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await expect(page.getByLabel("Email")).toHaveValue("")
  await expect(page.getByRole("heading", { name: "Sign in or create an account" })).toBeVisible()
  if (narrow) await capture("sign-in-empty-phone")
  else await capture("sign-in-empty")
  await page.getByLabel("Email").fill("a@b")
  await page.getByRole("button", { name: "Continue with email" }).click()
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible()
  if (narrow) await capture("sign-in-bad-email-phone")
  else await capture("sign-in-bad-email")
  await askForEmail(page, siteOrigin, address)
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible()
  if (narrow) await capture("check-email-phone")
  else await capture("check-email")
  const code = await codeEntry(page)
  await code.pressSequentially("000000")
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible()
  if (narrow) await capture("code-wrong-phone")
  else await capture("code-wrong")
}

export default async function drive(kit) {
  const { page, origin, siteOrigin, mailParts, capture, note } = kit
  const address = `look${Date.now().toString(36)}@example.com`
  await sitePages(kit, desktop, address)
  await sitePages(kit, phone, address)
  await page.setViewportSize(desktop)

  await askForEmail(page, siteOrigin, address)
  const first = await mailParts(address)
  await (await codeEntry(page)).fill(`${first.code.slice(0, 3)} ${first.code.slice(3)}`)
  await expect(page).toHaveURL(`${origin}/`)
  await leaveShow({ page, expect })
  await expect(page.getByRole("heading", { name: accountCopy.nameTitle })).toBeVisible()
  await capture("sign-up-name")
  await page.getByLabel(accountCopy.name, { exact: true }).fill("   ")
  await page.getByRole("button", { name: accountCopy.nameContinue, exact: true }).click()
  await expect(page.getByRole("alert")).toHaveText(accountCopy.nameInvalid)
  await page.reload()
  await leaveShow({ page, expect })
  await expect(page.getByRole("heading", { name: accountCopy.nameTitle })).toBeVisible()
  await page.setViewportSize(phone)
  await capture("sign-up-name-phone")
  await page.setViewportSize(desktop)
  await page.getByLabel(accountCopy.name, { exact: true }).fill("Nguyễn Quân")
  await page.getByRole("button", { name: accountCopy.nameContinue, exact: true }).click()
  await expect(page.locator("[data-account-name]")).toHaveText("Nguyễn Quân")
  await expect(page.getByRole("button", { name: productCopy.newDeck })).toBeVisible()
  await capture("signed-in-by-code")
  note(`${address} typed the emailed code with a space in it on ${siteOrigin} and landed on ${origin}/ signed in`)

  await page.goto(`${origin}/settings/account`)
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL(`${origin}/sign-in?next=%2Fsettings%2Faccount`)
  await expect(page.getByRole("heading", { name: "Sign in or create an account" })).toBeVisible()
  await capture("signed-out")
  await page.setViewportSize(phone)
  await capture("signed-out-phone")
  await page.setViewportSize(desktop)

  await askForEmail(page, siteOrigin, address)
  const second = await mailParts(address)
  expect(second.code).not.toBe(first.code)
  await page.goto(second.link)
  await expect(page).toHaveURL(`${origin}/`)
  await expect(page.getByRole("button", { name: productCopy.newDeck })).toBeVisible()
  await capture("signed-in-by-link")
  note(`the emailed link signed ${address} in at ${origin}/`)

  const skipped = await page.goto(`${siteOrigin}/sign-in?next=%2Fsettings%2Faccount`)
  expect(skipped?.request().redirectedFrom()?.url()).toBe(`${siteOrigin}/sign-in?next=%2Fsettings%2Faccount`)
  await expect(page).toHaveURL(`${origin}/settings/account`)
  await expect(page.locator("[data-account-name]")).toHaveText("Nguyễn Quân")
  await capture("signed-in-skips-sign-in")
  note(
    `${address}, already signed in, opened ${siteOrigin}/sign-in and the site redirected to ${origin}/settings/account before sending the form`,
  )

  await page.context().clearCookies()
  await page.context().addCookies([{ name: "airdesign.account", value: "a".repeat(32), url: siteOrigin }])
  await page.goto(`${siteOrigin}/sign-in?next=%2Fsettings%2Faccount`)
  await expect(page).toHaveURL(`${origin}/sign-in?next=%2Fsettings%2Faccount`)
  await expect(page.getByLabel("Email")).toBeVisible()
  expect((await page.context().cookies()).map((cookie) => cookie.name)).not.toContain("airdesign.account")
  note(
    "a stale account cookie costs one trip: the site sends it to the app, whose 401 clears it, and the app's own sign-in page shows the form",
  )
  await page.goto(second.link)
  await expect(page).toHaveURL(`${siteOrigin}/sign-in/expired`)
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await capture("link-expired")
  await page.setViewportSize(phone)
  await capture("link-expired-phone")
  note("a link used twice sends the browser to the site's expired page")
  await page.setViewportSize(desktop)
  await page.getByRole("link", { name: "Get a new link" }).click()
  await expect(page.getByLabel("Email")).toHaveValue(address)
  note(`Get a new link opens sign-in with ${address} still in the field`)

  await page.goto(`${siteOrigin}/sign-in`)
  await page.getByLabel("Email").fill("a@b")
  await page.getByRole("button", { name: "Continue with email" }).click()
  await expect(page.getByRole("alert")).toHaveText("Use an email like me@example.com.")
  await askForEmail(page, siteOrigin, address)
  const code = await codeEntry(page)
  await code.pressSequentially("000000")
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Code didn't work. Use the newest.")
  await expect(code).toHaveValue("")
  note(
    "an address the API would refuse is refused on the page with how to fix it, not a connection fault; a refused code leaves the field empty to retype",
  )

  await page.goto(`${siteOrigin}/sign-in/expired`)
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-size", "26px")
  await expect(page.locator("body > div")).toHaveCSS("background-color", "rgb(245, 245, 242)")
  note("the expired page has the sign-in page's canvas and 26 px heading")
  const paths = [kit.signInRoutes.email.path, kit.signInRoutes.code.path]
  const held = []
  for (const path of paths) {
    await page.route(
      `${siteOrigin}${path}`,
      async (route) => {
        held.push(path)
        await delay(5500)
        await route.continue()
      },
      { times: 1 },
    )
  }
  await signUpName.drive(kit)
  expect(held).toEqual(paths)
  await capture("sign-up-name-slow-replies")
}
