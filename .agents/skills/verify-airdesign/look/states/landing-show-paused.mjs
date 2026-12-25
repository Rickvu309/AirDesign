import playing from "./landing-show-playing.mjs"

async function drive(kit) {
  await playing.drive(kit)
  await kit.page.locator("[data-hero]").getByRole("button", { name: "Pause the headline show" }).click()
}

export default { name: "landing-show-paused", design: null, drive }
