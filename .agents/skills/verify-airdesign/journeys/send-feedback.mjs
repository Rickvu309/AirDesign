import { expect } from "@playwright/test"
import { packageBuild } from "../../../../tooling/shared/package-build.mjs"
import { accountCopy, settingsCopy, shortcutCopy } from "../bin/product-copy.mjs"
import { openAccount } from "../look/open-account.mjs"
import { openFeedbackMenu } from "../look/open-feedback.mjs"

const { feedbackCopy: copy } = await import("../../../../apps/web/src/copy/feedback-copy.ts")
const { Enter, Escape } = shortcutCopy.keyNames

function surfaceColors(dialog) {
  return dialog.evaluate((element) => {
    const { backgroundColor, color } = getComputedStyle(element)
    return { backgroundColor, color }
  })
}

async function verifyFeedback(kit, surface, cookie, colors) {
  const { page, post, holdReply, failReply, note } = kit
  const capture =
    surface === "home" ? kit.capture : (label) => kit.capture(label.replace("feedback-", "feedback-editor-"))
  const { feedbackRoute } = await packageBuild(kit.repo, "@airdesign/catalog")
  const { trigger, deck } = await openFeedbackMenu(kit, surface)
  const row = page.getByRole(surface === "home" ? "menuitem" : "option", { name: copy.title, exact: true })
  await capture("feedback-menu")
  await row.click()
  const dialog = page.getByRole("dialog", { name: copy.title, exact: true })
  const box = dialog.getByRole("textbox", { name: copy.label, exact: true })
  const send = dialog.getByRole("button", { name: copy.send, exact: true })
  await expect(box).toBeFocused()
  await expect(send).toBeDisabled()
  expect(await surfaceColors(dialog)).toEqual(colors)
  await capture("feedback-empty")
  await box.press(Escape)
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await row.click()

  const text = "The slide preview jumped.\nIt happened when I opened a deck."
  await box.fill("The slide preview jumped.")
  await box.press(Enter)
  await box.pressSequentially("It happened when I opened a deck.")
  await expect(box).toHaveValue(text)

  const restoreReply = await failReply(feedbackRoute, { status: 503, json: {} })
  await send.click()
  await expect(dialog.getByRole("alert")).toHaveText(copy.failed)
  await expect(box).toHaveValue(text)
  await expect(send).toBeEnabled()
  await capture("feedback-failed")
  await restoreReply()

  const { received, release } = await holdReply(feedbackRoute)
  const request = page.waitForRequest((request) => new URL(request.url()).pathname === feedbackRoute.path)
  await box.press(`ControlOrMeta+${Enter}`)
  await received
  expect((await request).postDataJSON()).toEqual({ text, page: surface, ...(deck ? { deck } : {}) })
  const sending = dialog.getByRole("button", { name: copy.sending, exact: true })
  await expect(sending).toHaveAttribute("aria-busy", "true")
  await expect(sending).toBeDisabled()
  await box.press(`ControlOrMeta+${Enter}`)
  await capture("feedback-sending")
  const savedReply = page.waitForResponse((response) => new URL(response.url()).pathname === feedbackRoute.path)
  await release()
  const saved = await savedReply
  expect(saved.status()).toBe(200)
  expect(await saved.json()).toEqual({ ok: true })
  await expect(dialog.getByRole("status")).toHaveText(copy.sent)
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)
  await capture("feedback-sent")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()

  for (let report = 1; report < 20; report += 1) {
    expect((await post(feedbackRoute, { text: `Test report ${report}` }, cookie)).status).toBe(200)
  }
  await trigger.click()
  await row.click()
  await box.fill(text)
  const refusal = page.waitForResponse((response) => new URL(response.url()).pathname === feedbackRoute.path)
  await send.click()
  const limited = await refusal
  expect(limited.status()).toBe(429)
  const answer = await limited.json()
  expect(answer).toMatchObject({ ok: false, refusal: "limit", retryAt: expect.any(String) })
  await expect(box).toHaveValue(text)
  const alert = dialog.getByRole("alert")
  await expect(alert).not.toBeEmpty()
  await expect(send).toBeDisabled()
  await capture("feedback-limit")
  await expect(alert).toContainText("You can send another")
  await expect(alert).not.toContainText("UTC")
  note(
    `${surface}: two clicks opened feedback. The API accepted the retry with the right page and deck, and refused the twenty-first report.`,
  )
}

export default async function drive(kit) {
  await openAccount(kit)
  await kit.page
    .locator("[data-settings-content]")
    .getByRole("button", { name: settingsCopy.deleteAccount, exact: true })
    .click()
  const reference = kit.page.getByRole("dialog", { name: accountCopy.deleteTitle })
  await expect(reference).toBeVisible()
  const colors = await surfaceColors(reference)
  await kit.capture("delete-account-reference")
  const home = await kit.signIn()
  await verifyFeedback(kit, "home", home.cookie, colors)
  const editor = await kit.signIn()
  await verifyFeedback(kit, "editor", editor.cookie, colors)
}
