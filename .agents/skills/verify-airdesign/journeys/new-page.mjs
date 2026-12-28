import { readFileSync } from "node:fs"
import { join } from "node:path"
import { expect } from "@playwright/test"
import {
  homeCopy,
  pageSizeWords,
  placeholderRoles,
  productCopy,
  productWords,
  silentStep,
  slideListCopy,
} from "../bin/product-copy.mjs"
import { newDoomDeck } from "../bin/new-deck.mjs"
import { node, openDesign } from "../look/doom-deck.mjs"
import { entries } from "../look/doom-slides.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"
import { folded, pressUndo, retype, settled } from "./parts/by-hand.mjs"
import { secondTab } from "./tabs-offline.mjs"

const [asDeck, asPage] = Object.keys(productWords)
const deckId = "s:1"
const rowId = "s:2"
const wide = { w: 1920, h: 1080 }
const standard = { w: 1440, h: 1080 }
const deckWords = /\b(?:slide|deck)s?\b/i
const poster = "Doors open on 14 March"
const typedOffline = "Doors open at seven, typed offline"
const typedBeside = "Free entry, typed in the other tab"

const deckAt = (page) => new URL(page.url()).pathname.slice("/s/".length)
const ratioOf = ({ w, h }) => w / h

async function pickPage(page, format, opened = () => {}) {
  let presses = 0
  const press = async (control) => {
    await control.click()
    presses += 1
  }
  const { name, size } = pageSizeWords[format]
  await press(page.getByRole("button", { name: homeCopy.newFile, exact: true }))
  await expect(page.getByRole("menuitem").first()).toHaveText(homeCopy.kinds.deck)
  await press(page.getByRole("menuitem", { name: homeCopy.kinds.page, exact: true }))
  await opened()
  await press(page.getByRole("menuitem", { name: `${name} ${size}`, exact: true }))
  return presses
}

function sizeIn(repo, format) {
  const { variables } = JSON.parse(
    readFileSync(join(repo, `packages/taste/files/variables/formats/${format}.json`), "utf8"),
  )
  return { w: variables["layout.slide.w"], h: variables["layout.slide.h"] }
}

const shownWords = (page) =>
  page.evaluate(() => {
    const named = ["aria-label", "aria-description", "aria-roledescription", "placeholder", "title", "alt"]
    const labels = [...document.querySelectorAll("*")].flatMap((each) =>
      named.map((name) => each.getAttribute(name)).filter(Boolean),
    )
    return [document.title, ...document.body.innerText.split("\n"), ...labels]
  })

async function saysPage(page, where) {
  const words = await shownWords(page)
  expect(words.join("\n"), `${where} is on screen`).toMatch(/\bpage\b/i)
  expect(
    words.filter((each) => deckWords.test(each)),
    `${where} says page, never slide or deck`,
  ).toEqual([])
}

async function boxShape(locator, size, where) {
  const box = await locator.boundingBox()
  expect(Math.abs(box.width / box.height - ratioOf(size)), `${where} has the page's shape`).toBeLessThan(0.03)
}

export default async function drive(kit) {
  const { page, context, capture, note, post, deckRoutes, accountRoutes } = kit
  const portrait = sizeIn(kit.repo, "portrait")
  const person = await kit.signIn()
  const fileOf = async (deck, cookie) => {
    const held = await folded(kit, { deck, cookie })
    const nodes = Object.values(held)
    return { ...held[deckId], nodes, units: nodes.filter((each) => each.parent?.id === rowId).length }
  }
  const listed = async (cookie) => (await post(deckRoutes.list, {}, cookie)).json

  await page.goto("/")
  const presses = await pickPage(page, "portrait", () => capture("page-sizes"))
  expect(presses, "a person makes a Portrait page from Home in three presses").toBe(3)
  await page.locator("[data-editor-ready]").waitFor()
  const made = deckAt(page)
  const start = await fileOf(made, person.cookie)
  expect(start.product).toBe(asPage)
  expect(start.size).toEqual(portrait)
  expect(start.units).toBe(1)
  await boxShape(page.locator("[data-slide-box]"), portrait, "the canvas")
  await boxShape(page.locator("[data-slide-thumb]").first(), portrait, "the filmstrip")
  await saysPage(page, "the editor")
  await capture("page-editor")
  note(
    `Three presses on Home made page ${made}: product page, ${start.size.w} x ${start.size.h} on the server, and no slide or deck word in the editor.`,
  )

  const words = slideListCopy.page
  await page.getByRole("button", { name: words.newSlide, exact: true }).click()
  await expect(entries(page)).toHaveCount(2)
  await expect.poll(async () => (await fileOf(made, person.cookie)).units).toBe(2)
  await saysPage(page, "the editor after a new page")
  await pressUndo(page)
  await expect(entries(page)).toHaveCount(1)
  await expect.poll(async () => (await fileOf(made, person.cookie)).units).toBe(1)
  await pressUndo(page, true)
  await expect(entries(page)).toHaveCount(2)
  await expect.poll(async () => (await fileOf(made, person.cookie)).units).toBe(2)
  const kept = await fileOf(made, person.cookie)
  expect({ product: kept.product, size: kept.size }).toEqual({ product: asPage, size: portrait })
  await capture("page-added-undone-redone")
  await openDesign(page)
  await saysPage(page, "the Design panel")
  await capture("page-design-panel")
  note("Added a page, undid it and redid it; the filmstrip and the server agreed at 2, 1 and 2 pages.")

  await page.goto("/")
  await newDoomDeck(page)
  const deck = deckAt(page)
  const plain = await fileOf(deck, person.cookie)
  expect(plain.product ?? asDeck).toBe(asDeck)
  expect(plain.size).toEqual(wide)
  expect(plain.name).toBe(productCopy.blankDeck)
  expect(plain.nodes.filter((each) => each.text).map((each) => each.text.chars)).toEqual([
    "Untitled",
    placeholderRoles.subTitle,
  ])
  await expect(page.getByRole("button", { name: slideListCopy.deck.addSlide, exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: words.newSlide, exact: true })).toHaveCount(0)
  await capture("deck-editor")
  note("New, then Deck, still made a 1920 x 1080 deck named Blank deck, with Untitled and Subtitle.")

  const pickStandard = async ({ cookie }) =>
    expect((await post(accountRoutes.format, { format: "standard" }, cookie)).json).toMatchObject({ ok: true })
  await pickStandard(person)
  await page.goto("/")
  await newDoomDeck(page)
  expect((await fileOf(deckAt(page), person.cookie)).size).toEqual(standard)
  await page.goto("/")
  await pickPage(page, "story")
  await page.locator("[data-editor-ready]").waitFor()
  const story = await fileOf(deckAt(page), person.cookie)
  expect({ product: story.product, size: story.size }).toEqual({ product: asPage, size: sizeIn(kit.repo, "story") })
  note("With the account on 4:3, a new deck was 1440 x 1080 and a Story page kept its own size.")

  await page.goto("/")
  const card = page.locator(`[data-deck="${made}"]`)
  await expect(card.getByRole("img", { name: productWords.page.mark, exact: true })).toBeVisible()
  await expect(card.locator("[data-deck-thumbnail]")).toBeVisible(settled)
  await boxShape(card.locator("[data-deck-thumbnail]"), portrait, "Home's thumbnail")
  await expect(
    page.locator(`[data-deck="${deck}"]`).getByRole("img", { name: homeCopy.kinds.deck, exact: true }),
  ).toBeVisible()
  await page
    .getByRole("group", { name: homeCopy.filter, exact: true })
    .getByRole("button", { name: productWords.page.filter, exact: true })
    .click()
  await expect(page.locator(`[data-deck="${deck}"]`)).toHaveCount(0)
  await expect(card).toBeVisible()
  await capture("home-pages")
  const { name } = (await listed(person.cookie)).decks.find((entry) => entry.deck === made)
  await card.getByRole("button", { name: `${name} actions`, exact: true }).click()
  await page.getByRole("menuitem", { name: productCopy.moveToTrash, exact: true }).click()
  await expect(page.locator("[data-sonner-toast]").getByText(productCopy.moved, { exact: true })).toBeVisible()
  await expect.poll(async () => (await listed(person.cookie)).trash.map((entry) => entry.deck)).toEqual([made])
  await page.goto("/trash")
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
  await capture("page-in-trash")
  await page.getByRole("button", { name: "Restore", exact: true }).click()
  await expect
    .poll(async () => (await listed(person.cookie)).decks.find((entry) => entry.deck === made)?.product)
    .toBe(asPage)
  await page.goto("/")
  await expect(card.getByRole("img", { name: productWords.page.mark, exact: true })).toBeVisible()
  const restored = await fileOf(made, person.cookie)
  expect({ product: restored.product, size: restored.size, units: restored.units }).toEqual({
    product: asPage,
    size: portrait,
    units: 2,
  })
  note("Home marks the file Page and filters by it; Trash and Restore brought it back with its size and both pages.")

  const owner = await kit.signIn()
  await pickStandard(owner)
  const call = await connectOutsideAgent(kit, owner.cookie, "Page agent")
  const execute = async (args) => {
    const answer = await call("execute", args)
    expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true })
    return answer
  }
  const agentPage = await execute({
    script: `
      createDeck({ product: "page", format: "portrait", name: "Launch poster" })
      insert({ parent: get().slides[0], kind: "text", textStyle: "title", text: ${JSON.stringify(poster)}, box: { x: 80, y: 80, w: 920, h: 200 } })
    `,
  })
  const opened = { deck: agentPage.deck, cookie: owner.cookie }
  const filled = await fileOf(opened.deck, opened.cookie)
  expect({ product: filled.product, size: filled.size, name: filled.name }).toEqual({
    product: asPage,
    size: portrait,
    name: "Launch poster",
  })
  await page.goto(`/s/${opened.deck}`)
  await page.locator("[data-editor-ready]").waitFor()
  const canvas = page.locator("[data-slide-box]")
  await expect(canvas.getByText(poster, { exact: true })).toBeVisible(settled)
  await capture("agent-page")
  expect(await call("get_app_state", {})).toMatchObject({
    openDeck: { deck: opened.deck },
    decks: [{ deck: opened.deck, product: asPage }],
  })
  await call(silentStep, { deck: opened.deck, runId: agentPage.runId })
  const undone = await call("undo_run", { deck: opened.deck, runId: agentPage.runId })
  expect(undone, JSON.stringify(undone)).toMatchObject({ ok: true })
  await expect(canvas.getByText(poster, { exact: true })).toHaveCount(0)
  const emptied = await fileOf(opened.deck, opened.cookie)
  expect(emptied.nodes.filter((each) => each.text && each.parent)).toEqual([])
  expect({ product: emptied.product, size: emptied.size, units: emptied.units }).toEqual({
    product: asPage,
    size: portrait,
    units: 1,
  })
  await capture("agent-run-undone")
  note(
    "One agent call on a 4:3 account made and filled a Portrait page; undo_run took the words back and left the page.",
  )

  const custom = await execute({ script: 'createDeck({ product: "page", size: { w: 1200, h: 628 } })' })
  const banner = await fileOf(custom.deck, owner.cookie)
  expect({ product: banner.product, size: banner.size }).toEqual({ product: asPage, size: { w: 1200, h: 628 } })
  const agentDeck = await fileOf((await execute({ script: "createDeck()" })).deck, owner.cookie)
  expect({ product: agentDeck.product ?? asDeck, size: agentDeck.size }).toEqual({ product: asDeck, size: standard })
  note("The agent made a 1200 x 628 page of its own size, and its plain createDeck() stayed a 4:3 deck.")

  const notes = await execute({
    deck: opened.deck,
    script: `
      const parent = get().slides[0]
      const doors = insert({ parent, kind: "text", text: "Doors", box: { x: 80, y: 200, w: 900, h: 80 } })
      const entry = insert({ parent, kind: "text", text: "Entry", box: { x: 80, y: 600, w: 900, h: 80 } })
      ;({ doors, entry })
    `,
  })
  const { doors, entry } = notes.result
  await call(silentStep, { deck: opened.deck, runId: notes.runId })
  const other = await secondTab(kit, opened.deck)
  for (const tab of [page, other]) await expect(node(tab, entry)).toBeVisible(settled)
  await context.setOffline(true)
  await retype(page, doors, typedOffline)
  await page.getByRole("button", { name: words.newSlide, exact: true }).click()
  await expect(entries(page)).toHaveCount(2)
  await expect(page.getByRole("status").filter({ hasText: productCopy.savedOffline })).toBeVisible(settled)
  await capture("page-offline")
  await retype(other, entry, typedBeside)
  await expect.poll(async () => (await folded(kit, opened))[entry].text.chars, settled).toBe(typedBeside)
  expect((await fileOf(opened.deck, opened.cookie)).units).toBe(1)
  await context.setOffline(false)
  await expect.poll(async () => (await folded(kit, opened))[doors].text.chars, settled).toBe(typedOffline)
  await expect.poll(async () => (await fileOf(opened.deck, opened.cookie)).units, settled).toBe(2)
  for (const tab of [page, other]) {
    await expect(entries(tab)).toHaveCount(2, settled)
    await entries(tab).first().click()
    const shown = tab.locator("[data-slide-box]")
    await expect(shown.getByText(typedOffline, { exact: true })).toBeVisible(settled)
    await expect(shown.getByText(typedBeside, { exact: true })).toBeVisible(settled)
  }
  expect((await fileOf(opened.deck, opened.cookie)).size).toEqual(portrait)
  await capture("page-tabs-agree")
  await other.context().close()
  note("Words typed and a page added offline replayed beside the other tab's words, and both tabs show one file.")
}
