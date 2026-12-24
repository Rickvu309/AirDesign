import { expect } from "@playwright/test"
import { productCopy } from "../../bin/product-copy.mjs"

async function drive(kit) {
  await kit.page.route(
    (url) => url.pathname === "/sign-in",
    (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<main style='font:16px sans-serif;padding:32px'>Sign in</main>",
      }),
  )
  await kit.page.goto("/s/lost-deck")
  await expect(
    kit.page.getByText(productCopy.deckOpenFailed).or(kit.page.getByText("Sign in", { exact: true })),
  ).toBeVisible()
}

export default { name: "deck-signed-out", design: null, drive }
