import { expect, type Page } from "@playwright/test"
import { test } from "./deck-test"
import { serveSite, signedOut, type ServedSite } from "./site-server.ts"

let site: ServedSite

test.beforeAll(async () => {
  site = await serveSite()
})

test.afterAll(async () => {
  await site.close()
})

test.use({ storageState: signedOut })

const token = "t".repeat(43)

async function answerWaitlist(page: Page, join: { status: number; body: object }) {
  const asked: { path: string; body: unknown }[] = []
  await page.route(/\/waitlist\/(join|leave)$/, async (route) => {
    const path = new URL(route.request().url()).pathname
    asked.push({ path, body: route.request().postDataJSON() })
    const answer = path.endsWith("/join") ? join : { status: 200, body: { ok: true } }
    await route.fulfill({ status: answer.status, contentType: "application/json", body: JSON.stringify(answer.body) })
  })
  return asked
}

async function actionTops(page: Page): Promise<number[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("section[aria-label]")].map((section) => {
      const shown = [...section.querySelectorAll("a.h-11, button.h-11, p.h-11")].filter(
        (node) => node.getBoundingClientRect().height > 0,
      )
      return Math.round(shown.at(-1)?.getBoundingClientRect().top ?? -1)
    }),
  )
}

for (const path of ["/pricing", "/"]) {
  test(`${path}: Pro shows no price, joins in place, stays joined on return and leaves`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const asked = await answerWaitlist(page, { status: 200, body: { ok: true, token } })
    await page.goto(`${site.origin}${path}`)
    const pro = page.locator("section[aria-label=Pro]")
    await expect(pro.getByText("Not yet", { exact: true })).toBeVisible()
    await expect(page.getByText(/\$12|per editor|a month/)).toHaveCount(0)
    for (const width of [844, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(new Set(await actionTops(page)).size, `form actions line up at ${String(width)}`).toBe(1)
    }

    const field = pro.getByLabel("Email for the Pro waitlist")
    await field.fill("Ada@Example.com")
    await field.press("Enter")
    const status = pro.getByText("You're on the waitlist")
    await expect(status).toBeVisible()
    await expect(status).toBeFocused()
    expect(await status.evaluate((node) => getComputedStyle(node).outlineStyle)).not.toBe("solid")
    expect(asked).toEqual([{ path: "/waitlist/join", body: { email: "ada@example.com" } }])
    for (const width of [844, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(new Set(await actionTops(page)).size, `joined actions line up at ${String(width)}`).toBe(1)
    }

    await page.reload()
    await expect(status).toBeVisible()
    await expect(field).toBeHidden()

    await pro.getByRole("button", { name: "Leave the waitlist" }).click()
    await expect(field).toBeVisible()
    await expect(field).toBeFocused()
    await expect(pro.getByRole("status")).toHaveText("You left the waitlist.")
    expect(asked.at(-1)).toEqual({ path: "/waitlist/leave", body: { token } })
    await page.reload()
    await expect(field).toBeVisible()
  })
}

test("a bad address marks the field, a busy server only says how long to wait", async ({ page }) => {
  await answerWaitlist(page, { status: 429, body: { ok: false, refusal: "busy", minutes: 42 } })
  await page.goto(`${site.origin}/pricing`)
  const pro = page.locator("section[aria-label=Pro]")
  const field = pro.getByLabel("Email for the Pro waitlist")
  await field.fill("ada")
  await field.press("Enter")
  await expect(pro.getByRole("alert")).toHaveText("Use an email like me@example.com.")
  await expect(field).toHaveAttribute("aria-invalid", "true")
  await field.fill("ada@example.com")
  await expect(pro.getByRole("alert")).toHaveCount(0)
  await field.press("Enter")
  await expect(pro.getByRole("alert")).toHaveText("Unable to join right now. Try again in 42 minutes.")
  await expect(field).not.toHaveAttribute("aria-invalid", "true")
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  }
})
