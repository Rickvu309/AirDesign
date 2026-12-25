import { createHash, randomBytes } from "node:crypto"
import { expect } from "@playwright/test"
import { accountCopy, exportCopy, productCopy, settingsCopy, templateCopy } from "../bin/product-copy.mjs"
import { slowPaint } from "../look/doom-deck.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"
import { leaveShow } from "./first-show.mjs"

export default async function drive(kit) {
  const { page, context, origin, siteOrigin, mailParts, post, oauthRoutes, capture, note } = kit
  const own = new Set([origin, siteOrigin])
  const outside = []
  const isOutside = (url) => url.protocol.startsWith("http") && !own.has(url.origin)
  context.on("request", (request) => {
    const url = new URL(request.url())
    if (isOutside(url)) outside.push(url.href)
  })
  await context.route(isOutside, (route) => route.abort())
  await page.addInitScript(() => {
    window.print = () => {}
  })

  const email = `outside${Date.now().toString(36)}@example.com`
  await page.goto("/")
  await expect(page).toHaveURL(`${origin}/sign-in?next=%2F`)
  await page.getByLabel("Email").fill(email)
  await page.getByRole("button", { name: "Continue with email" }).click()
  await expect(page).toHaveURL(`${origin}/sign-in/check`)
  await expect(page.locator("[data-code-box][data-active]")).toHaveCount(1)
  const { code } = await mailParts(email)
  await page.getByLabel("Or enter the 6-digit code").fill(code)
  await expect(page).toHaveURL(`${origin}/`)
  await leaveShow({ page, expect })
  await page.getByLabel(accountCopy.name, { exact: true }).fill("Stranger")
  await page.getByRole("button", { name: accountCopy.nameContinue, exact: true }).click()
  await page.getByRole("button", { name: productCopy.newDeck }).click()
  await page.locator("[data-editor-ready]").waitFor()
  await capture("editor")

  await page.getByRole("button", { name: templateCopy.share, exact: true }).click()
  await page.getByRole("tab", { name: templateCopy.exportTab }).click()
  await page.getByRole("dialog").getByRole("button", { name: exportCopy.action }).click()
  await expect(page.locator("[data-print-page]")).toHaveCount(1, slowPaint)
  await page.evaluate(() => dispatchEvent(new Event("afterprint")))
  await page.keyboard.press("Escape")

  for (const tab of ["account", "agents", "usage"]) {
    await page.goto(`/settings/${tab}`)
    await expect(page.getByRole("heading", { name: settingsCopy.title, level: 1 })).toBeVisible()
  }

  const cookie = (await context.cookies(origin)).map(({ name, value }) => `${name}=${value}`).join("; ")
  const call = await connectOutsideAgent(kit, cookie, "Outside hosts")
  const made = await call("execute", { script: "createDeck()" })
  expect(made).toMatchObject({ ok: true })
  const callback = "http://127.0.0.1:33419/callback"
  const client = (await post(oauthRoutes.register, { client_name: "Consent page", redirect_uris: [callback] })).json
  const challenge = createHash("sha256").update(randomBytes(32).toString("base64url")).digest("base64url")
  const consent = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: callback,
    response_type: "code",
    code_challenge: challenge,
    code_challenge_method: "S256",
  })
  await page.goto(`/oauth/authorize?${consent}`)
  await expect(page.getByRole("button", { name: /Allow|Approve|Connect/ }).first()).toBeVisible(slowPaint)
  await capture("consent")

  expect(outside).toEqual([])
  note(
    `signed in on ${origin}/sign-in, made a deck, exported a PDF, opened every settings page, connected an agent and opened the consent page; the browser asked no host but ${origin} and ${siteOrigin}`,
  )
}
