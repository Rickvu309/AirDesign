import { expect } from "@playwright/test"
import { designCopy } from "../../bin/product-copy.mjs"
import { designing, storeRetiredTheme } from "../doom-design.mjs"

async function drive(kit) {
  const opened = await designing(kit, "text", "shape")
  await storeRetiredTheme(kit, opened, "midnight")
  await expect(kit.page.locator("[data-theme-row]").getByText("Midnight", { exact: true })).toBeVisible()
  await expect(kit.page.getByRole("button", { name: designCopy.useTheme("House") })).toBeVisible()
}

export default { name: "design-theme-options", design: null, drive }
