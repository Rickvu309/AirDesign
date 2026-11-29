import { expect } from "@playwright/test"
import { openAccount } from "../open-account.mjs"

export default {
  name: "account-slide-size",
  design: "/screens/s81-03-settings-settings-account-tab",
  async drive(kit) {
    await openAccount(kit)
    const [wide, standard] = [0, 1].map((at) => kit.page.locator("[data-segments] button").nth(at))
    await standard.click()
    await expect(standard).toHaveAttribute("aria-pressed", "true")
    await wide.focus()
    await kit.page.keyboard.press("Tab")
    await expect(standard).toBeFocused()
  },
}
