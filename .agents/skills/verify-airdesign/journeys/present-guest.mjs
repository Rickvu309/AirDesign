import { expect } from "@playwright/test"
import { packageBuild } from "../../../../tooling/shared/package-build.mjs"
import { presentCopy } from "../bin/product-copy.mjs"
import { node, openDoomDeck } from "../look/doom-deck.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"
import { folded, retype, settled } from "./parts/by-hand.mjs"

const figureTitle = "Extraction tank, words kept from the guest"
const hiddenWords = "Draft words the owner hid"
const typedTitle = "Churn fell after the pricing change"
const edited = "Edited while the guest watched"

async function guestOnSlowLink(kit, foldPath) {
  const guest = await kit.context.browser().newContext({ baseURL: kit.origin, viewport: { width: 1600, height: 1000 } })
  const page = await guest.newPage()
  const link = await guest.newCDPSession(page)
  await link.send("Network.enable")
  await link.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  const folds = []
  page.on("response", async (response) => {
    if (response.url().includes(foldPath)) folds.push(await response.text())
  })
  return { guest, page, folds }
}

function isUnder(fold, id, root) {
  let at = fold.nodes[id]
  while (at !== undefined) {
    if (at.id === root) return true
    at = at.parent === undefined ? undefined : fold.nodes[at.parent.id]
  }
  return false
}

export default async function drive(kit) {
  const { page, capture, note } = kit
  const { formatHeaders, presentRoutes, shareRoutes } = await packageBuild(kit.repo, "@airdesign/catalog")
  const opened = await openDoomDeck(kit)
  const { deck, cookie } = opened
  const call = await connectOutsideAgent(kit, cookie, "Present agent")
  const placed = await call("execute", {
    deck,
    script: `
      const second = insert({ kind: "slide" })
      const figure = insert({ kind: "block", block: "figure", parent: second, title: ${JSON.stringify(figureTitle)} })
      const third = insert({ kind: "slide" })
      const chart = insert({ kind: "block", block: "column", parent: third, title: "Churn by region", rows: [["North", 12], ["South", 7]], box: { x: 120, y: 120, w: 1100 } })
      insert({ parent: third, kind: "text", text: ${JSON.stringify(hiddenWords)}, hidden: true, box: { x: 1300, y: 160, w: 500, h: 60 } })
      ;({ figure, chart })
    `,
  })
  expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true })
  const { figure, chart } = placed.result
  expect(await call("stop_run", { deck, runId: placed.runId })).toMatchObject({ ok: true })
  await page.locator("[data-slide-entry]").nth(2).click()
  const chartTitle = Object.values(await folded(kit, opened)).find(
    (each) => each.text?.chars?.includes("Churn by region") && each.id !== chart,
  )
  await retype(page, chartTitle.id, typedTitle)
  await expect.poll(async () => (await folded(kit, opened))[chartTitle.id]?.hand?.["text.chars"], settled).toBe(true)

  await page.locator("[data-present-options]").click()
  await page.getByRole("menuitem", { name: presentCopy.copyLink }).click()
  await expect(page.getByRole("menuitem", { name: presentCopy.copied })).toBeVisible()
  const token = (await kit.post(shareRoutes.people, { deck }, cookie)).json.present
  expect(token).toMatch(/^[\w-]{22}$/)
  await page.keyboard.press("Escape")
  await page.locator("[data-slide-entry]").nth(0).click()
  await page.getByRole("button", { name: presentCopy.present, exact: true }).click()
  const ownShow = page.locator("[data-present-show] [data-present-slide]")
  await expect(ownShow).toHaveAttribute("data-present-slide", "1")
  await page.keyboard.press("Escape")
  await expect(ownShow).toHaveCount(0)
  note("The person copied the present link from the Present menu and presented the deck themselves.")

  const { guest, page: watcher, folds } = await guestOnSlowLink(kit, presentRoutes.fold.path)
  let release = () => {}
  const arrived = new Promise((done) => {
    release = done
  })
  let asked = false
  await watcher.route(/\/block-figure-[\w-]{8}\.js$/, async (route) => {
    asked = true
    await arrived
    await route.continue()
  })
  await watcher.goto(`/p/${token}`)
  const shown = watcher.locator("[data-present-show] [data-present-slide]")
  await expect(shown).toHaveAttribute("data-present-slide", "1", settled)

  const firstTitle = Object.values(await folded(kit, opened))
    .filter((each) => each.parent?.id === opened.slide)
    .toSorted((one, other) => (one.parent.at < other.parent.at ? -1 : 1))[0]
  await retype(page, firstTitle.id, edited)
  await expect.poll(async () => (await folded(kit, opened))[firstTitle.id].text.chars, settled).toBe(edited)

  await watcher.keyboard.press("ArrowRight")
  await expect(shown).toHaveAttribute("data-present-slide", "2")
  const drawn = watcher.locator(`[data-present-show] [data-node="${figure}"]`)
  await expect(drawn).toBeVisible(settled)
  expect(asked, "a guest who only watches the figure fetches no drawing code").toBe(false)
  const box = await drawn.boundingBox()
  const [x, y] = [box.x + box.width / 2, box.y + (box.height * 2) / 3]
  await watcher.mouse.move(x, y)
  await watcher.mouse.down()
  await expect.poll(() => asked, settled).toBe(true)
  for (let step = 1; step <= 10; step += 1) await watcher.mouse.move(x + step * 10, y)
  await watcher.mouse.up()
  release()
  await expect(
    watcher.locator(`[data-present-show] [data-figure-live="${figure}"]`),
    "the guest's drag, made before the figure's code arrived, turned the figure",
  ).toHaveCount(1, settled)
  await expect(shown, "the guest's drag turned the figure and the show stayed on its slide").toHaveAttribute(
    "data-present-slide",
    "2",
  )
  await capture("guest-turned-figure", { of: watcher })
  await watcher.keyboard.press("ArrowRight")
  await expect(shown).toHaveAttribute("data-present-slide", "3")
  await expect(watcher.locator("[data-present-show]").getByText(typedTitle, { exact: true })).toBeVisible(settled)
  await watcher.keyboard.press("ArrowRight")
  await expect(watcher.getByText(presentCopy.end, { exact: true }).first()).toBeVisible()

  expect(folds.length).toBeGreaterThan(0)
  for (const text of folds) {
    const { fold } = JSON.parse(text)
    const layers = Object.values(fold.nodes)
    expect(
      layers.filter((each) => each.hand !== undefined),
      "the guest received no hand marks",
    ).toEqual([])
    expect(
      layers.filter((each) => each.bound !== undefined),
      "the guest received no bindings",
    ).toEqual([])
    expect(
      layers
        .filter((each) => each.parent !== undefined && !isUnder(fold, each.id, figure))
        .filter((each) => !/^Layer \d+$/.test(each.name ?? "Layer 0"))
        .map((each) => each.name),
      "the guest received no layer names",
    ).toEqual([])
    expect(text, "the guest received no hidden words").not.toContain(hiddenWords)
    expect(
      JSON.stringify(fold.nodes[figure]?.origin ?? {}),
      "the guest received no title kept in the figure's data",
    ).not.toContain(figureTitle)
    expect(
      layers.filter((each) => each.origin != null).map((each) => each.id),
      "only the figure keeps its scene",
    ).toEqual([figure])
  }
  const tried = await watcher.evaluate(
    async ({ path, deck, headers }) =>
      (
        await fetch(path, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ deck, edit: { once: "guest", author: { kind: "person", id: "guest" }, writes: [] } }),
        })
      ).status,
    { path: kit.doomRoutes.edit.path, deck, headers: formatHeaders },
  )
  expect(tried, "the guest cannot edit").toBe(401)

  await watcher.goto(`/p/${token}`)
  await expect(watcher.locator("[data-present-show]").getByText(edited, { exact: true })).toBeVisible(settled)
  await capture("guest-sees-edit", { of: watcher })
  note(
    "On a slow link the guest turned the figure before its code arrived, paged to the end, got no layer names, bindings, hand marks, hidden words or the figure's title, could not edit, and saw the person's edit on opening the link again.",
  )
  await guest.close()

  const sibling = new URL(kit.origin)
  sibling.port = "65000"
  await page.route(`${sibling.origin}/`, (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Sibling site</title>" }),
  )
  await kit.context.grantPermissions(["local-network-access"], { origin: sibling.origin })
  await page.goto(`${sibling.origin}/`)
  const forged = await page.evaluate(
    async ({ origin, routes, deck, headers }) => {
      const send = (path, body) =>
        fetch(`${origin}${path}`, {
          method: "POST",
          mode: "no-cors",
          credentials: "include",
          headers: { ...headers, "content-type": "text/plain" },
          body: JSON.stringify(body),
        }).then(
          () => "sent",
          (error) => String(error),
        )
      return [
        await send(routes.link, { deck, access: "everyone", role: "can-edit" }),
        await send(routes.trash, { deck }),
      ]
    },
    {
      origin: kit.origin,
      routes: { link: shareRoutes.link.path, trash: kit.deckRoutes.trash.path },
      deck,
      headers: formatHeaders,
    },
  )
  expect(forged, "both forged posts reached the server").toEqual(["sent", "sent"])
  const listed = (await kit.post(kit.deckRoutes.list, {}, cookie)).json
  expect(
    listed.trash.map((each) => each.deck),
    "a post forged from a sibling site did not trash the deck",
  ).not.toContain(deck)
  const people = (await kit.post(shareRoutes.people, { deck }, cookie)).json
  expect(people.link.access, "nor open it to everyone").toBe("restricted")
  await page.goto(`/s/${deck}`)
  await expect(page.locator("[data-editor-ready]")).toBeVisible(settled)
  await expect(node(page, firstTitle.id)).toBeAttached(settled)
  note(
    "Two posts forged from a sibling site on the same host with the person's cookie changed nothing: the deck is not in Trash and not open to everyone.",
  )
}
