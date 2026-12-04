import { expect } from "@playwright/test"
import { connectOutsideAgent } from "../../journeys/aira-panel.mjs"
import { openDoomDeck } from "../doom-deck.mjs"

const brands = [
  "microsoft.com",
  "slack.com",
  "netflix.com",
  "ibm.com",
  "stripe.com",
  "salesforce.com",
  "github.com",
  "airbnb.com",
]

const kitScript = (slide) => `const brands = ${JSON.stringify(brands)}
const [made] = copy({ from: "kit/partner-wall", parent: "${slide}", box: { x: 120, y: 280 } })
const slots = get({ target: made }).nodes.filter((node) => node.kind === "text")
if (slots.length > brands.length) remove({ targets: slots.slice(brands.length).map((slot) => slot.parent) })
const logos = brands.map((brand, at) => replace({ target: slots[at].id, kind: "picture", fill: { image: "brand:" + brand }, recolor: "text2" }))
balance({ targets: logos })
const { h } = get({ target: made }).box
move({ target: made, box: { y: 280 + Math.round((680 - h) / 2) } })
insert({ parent: "${slide}", kind: "text", textStyle: "title", text: "Our partners", box: { x: 120, y: 80, w: 1680, h: 120 } })`

const equalBoxes = (slide) => `const brands = ${JSON.stringify(brands)}
brands.forEach((brand, at) => insert({ parent: "${slide}", kind: "picture", fill: { image: "brand:" + brand }, recolor: "text2", box: { x: 144 + (at % 4) * 432, y: 412 + Math.floor(at / 4) * 208, w: 336, h: 112 } }))
insert({ parent: "${slide}", kind: "text", textStyle: "title", text: "Our partners", box: { x: 120, y: 80, w: 1680, h: 120 } })`

async function drive(kit) {
  const { page } = kit
  const { deck, cookie, slide } = await openDoomDeck(kit)
  const call = await connectOutsideAgent(kit, cookie, "Logo agent")
  const clear = `variables({ style: "consulting" }); remove({ targets: get({ target: "${slide}" }).children })`
  expect(await call("execute", { deck, script: clear })).toMatchObject({ ok: true })
  const built = await call("execute", { deck, script: kitScript(slide) })
  const placed = built.ok === true ? built : await call("execute", { deck, script: equalBoxes(slide) })
  expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true })
  await expect(page.locator('[data-slide-box] [data-paint="image"]')).toHaveCount(brands.length)
  await expect
    .poll(() =>
      page
        .locator('[data-slide-box] [data-paint="image"]')
        .evaluateAll((all) =>
          all.every((layer) =>
            [getComputedStyle(layer).maskImage, getComputedStyle(layer).backgroundImage].some((image) =>
              image.startsWith("url("),
            ),
          ),
        ),
    )
    .toBe(true)
}

export default { name: "design-logo-wall", design: null, drive }
