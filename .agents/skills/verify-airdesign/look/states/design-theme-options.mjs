import { expect } from "@playwright/test"
import { designing, storeRetiredTheme } from "../doom-design.mjs"

async function drive(kit) {
  const opened = await designing(kit, "text", "shape")
  await storeRetiredTheme(kit, opened, "midnight")
  await expect(kit.page.locator("[data-design-panel]").getByText("Midnight", { exact: true }).first()).toBeVisible()
}

export default { name: "design-theme-options", design: null, drive }
