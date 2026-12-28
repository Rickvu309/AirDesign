import { expect, type BrowserContext, type Page } from "@playwright/test"
import { airaCopy, airaStarters } from "../../apps/web/src/copy/aira-copy.ts"
import { deckViewCopy } from "../../apps/web/src/copy/deck-view-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { filmShapeCopy } from "../../apps/web/src/copy/film-shape-copy.ts"
import { templateCopy } from "../../apps/web/src/copy/template-copy.ts"
import * as doom from "../../packages/doom/src/index.ts"
import { type Stack, test } from "./api-stack"
import { landProps } from "./editor-deck"
import { filmGrounds, flashGrounds } from "./film-editor-art"
import { emptyFilm, newPhoto, scripted } from "./film-editor-page"

const { opening } = filmCopy.start

test("a phone starts a film from one message box, and the film takes the box's place above Aira", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const title = page.getByRole("heading", { name: opening.title })
  const composer = page.getByRole("textbox")
  await expect(title).toBeVisible()
  await expect(composer).not.toBeFocused()
  await expect(page.getByRole("button", { name: airaStarters.motion.deck[0] })).toHaveCount(0)
  await page.getByRole("button", { name: opening.ideas[0] }).click()
  await expect(composer).toHaveValue(opening.ideas[0])

  stack.photos.hold()
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "kettle.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  await expect(page.getByRole("img", { name: "Kettle" })).toBeVisible()
  const script = `const [photo] = get().photos
insert({ kind: "shot", name: "Boil", beats: 1, photo: photo.id })`
  stack.aira(
    {
      name: "scripted-tool.sse",
      fill: {
        id: "toolu_film",
        name: "airdesign_execute",
        input: JSON.stringify(JSON.stringify({ deck, summary: "Boil", script })),
      },
    },
    { name: "added-results-grid.sse" },
  )
  await composer.press("Enter")
  await expect(page.getByText(airaCopy.sendsWhenReady)).toBeVisible()
  stack.photos.release()
  await expect(title).toHaveCount(0)
  await expect(page.getByRole("button", { name: filmCopy.watch.again })).toBeVisible({ timeout: 20_000 })
  await expect(page.locator("[data-film-watch]")).toBeInViewport()
  await expect(composer).toBeInViewport()
})

test("a phone shows the person's picture while Aira works, then plays the finished video once without a sound", async ({
  page,
  context,
  stack,
}) => {
  await page.addInitScript(() => {
    const heard: number[] = []
    Object.assign(window, { heard })
    const set = AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime = function (...given) {
      heard.push(given[0])
      return set.apply(this, given)
    }
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const composer = page.getByRole("textbox")
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "kettle.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  await expect(page.getByRole("img", { name: "Kettle" })).toBeVisible()
  const makes = (name: string, place: string, ground: string) =>
    scripted(`toolu_${name}`, {
      deck,
      summary: name,
      script: `insert({ kind: "shot", name: "${name}", beats: 2, ${place}ground: "${ground}" })`,
    })
  const held = stack.hold()
  stack.aira(
    { ...makes("Ending", "", filmGrounds[0]), holdAfter: 1 },
    makes("Opening", "after: null, ", filmGrounds[1]),
    {
      name: "added-results-grid.sse",
    },
  )
  await composer.fill("A kettle that sings")
  await composer.press("Enter")
  await held
  const waiting = page.locator("[data-film-start]")
  await expect(waiting.getByRole("img", { name: "Kettle" })).toBeInViewport({ ratio: 1 })
  await expect(waiting.getByText(filmCopy.start.working)).toBeInViewport({ ratio: 1 })
  await expect(composer).toBeInViewport({ ratio: 1 })
  stack.release()
  await expect(page.getByRole("button", { name: filmCopy.watch.again })).toBeVisible({ timeout: 20_000 })
  await expect(page.locator("[data-film-clock]")).toHaveText("0:01 / 0:02")
  expect(
    await page.evaluate(() => (window as unknown as { heard: number[] }).heard.filter((share) => share > 0)),
  ).toEqual([])
})

test("a message waiting for its picture is still there when a person goes back and opens the video again", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.addInitScript((opening) => sessionStorage.setItem("airdesign.opening-deck", opening), deck)
  await page.goto(`/s/${deck}`)
  const composer = page.getByRole("textbox")
  await composer.fill("A launch video for Umfell")
  const asked = stack.photos.asked()
  stack.photos.hold()
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "kettle.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  await expect(page.getByRole("img", { name: "Kettle" })).toBeVisible()
  await composer.press("Enter")
  await expect(page.getByText(airaCopy.sendsWhenReady)).toBeVisible()
  await expect.poll(() => stack.photos.asked()).toBeGreaterThan(asked)
  await page.getByRole("link", { name: deckViewCopy.back }).click()
  await expect(composer).toHaveCount(0)
  stack.photos.release()
  await page.goBack()
  await expect(composer).toHaveValue("A launch video for Umfell")
  await expect(page.getByText(airaCopy.addPicturesAgain)).toBeVisible()
})

test("a picture that arrived isn't asked for again when a person leaves before it is saved", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const composer = page.getByRole("textbox")
  await composer.fill("A launch video for Umfell")
  let saving = 0
  await page.route("**/doom/edit", (route) => {
    saving += 1
    return saving === 1 ? undefined : route.fallback()
  })
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "kettle.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  await expect.poll(() => saving).toBe(1)
  await page.reload()
  await expect(composer).toHaveValue("A launch video for Umfell")
  await expect(page.getByRole("img", { name: "Kettle" })).toBeVisible()
  await expect(page.getByText(airaCopy.addPicturesAgain)).toHaveCount(0)
})

async function uprightFilm(page: Page, context: BrowserContext, stack: Stack, beats: number) {
  await page.setViewportSize({ width: 390, height: 844 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
  const file = doom.deckNode(view)!.id
  await landProps(stack, { deck, cookie }, file, { size: { w: 1080, h: 1920 } })
  const script = `const one = insert({ kind: "shot", name: "Words", beats: ${String(beats)}, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Said", text: "Cook it first", size: 210, weight: "Bold", box: { x: 90, y: 700, w: 900, h: 500 } })`
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await page.goto(`/s/${deck}`)
  return { deck, cookie, file }
}

test("an upright film is large above Aira, and makes room while somebody writes", async ({ page, context, stack }) => {
  await uprightFilm(page, context, stack, 4)
  const picture = page.locator("[data-film-stage]")
  const composer = page.getByRole("textbox")
  const wide = async () => (await picture.boundingBox())!.width
  await expect(page.locator("[data-film-begin]")).toBeEnabled({ timeout: 20_000 })
  await expect.poll(wide).toBeGreaterThan(260)
  await expect(composer).toBeInViewport({ ratio: 1 })

  await composer.click()
  await expect.poll(wide).toBeLessThan(200)
  await composer.fill("Make the words land harder")
  stack.aira({ name: "added-results-grid.sse" })
  await composer.press("Enter")
  await expect.poll(wide).toBeGreaterThan(260)
  await expect(composer).not.toBeFocused()
  await expect(composer).toBeInViewport({ ratio: 1 })
  const asked = page.locator("[data-role=user]").getByText("Make the words land harder")
  await expect(asked).toBeVisible()
  await composer.click()
  await expect.poll(wide).toBeLessThan(200)
  await page.getByRole("button", { name: airaCopy.newChat }).click()
  await expect(asked).toHaveCount(0)
})

test("a phone saves the video and hands it to another app from the window that copies the link", async ({
  page,
  context,
  stack,
}) => {
  await page.addInitScript(() => {
    const sent: string[] = []
    Object.assign(window, { sent })
    navigator.canShare = ({ files } = {}) => files?.[0]?.type === "video/mp4"
    navigator.share = async ({ files } = {}) => void sent.push(files![0]!.name)
  })
  const { deck, cookie, file } = await uprightFilm(page, context, stack, 1)
  const words = filmCopy.export
  await page.getByRole("button", { name: templateCopy.share, exact: true }).click()
  const dialog = page.getByRole("dialog")
  const inOrder = [
    dialog.getByRole("button", { name: words.phone.save }),
    dialog.getByRole("button", { name: templateCopy.closedLink.open }),
    dialog.getByRole("textbox", { name: templateCopy.invitePlaceholder }),
  ]
  for (const each of inOrder) await expect(each).toBeInViewport({ ratio: 1 })
  const tops = await Promise.all(inOrder.map(async (each) => (await each.boundingBox())!.y))
  expect(tops).toEqual(tops.toSorted((one, other) => one - other))
  const video = page.waitForEvent("download")
  await dialog.getByRole("button", { name: words.phone.save }).click()
  const name = (await video).suggestedFilename()
  expect(name).toMatch(/\.mp4$/)
  await expect(dialog.getByRole("button", { name: words.again })).toBeInViewport({ ratio: 1 })
  await dialog.getByRole("button", { name: words.phone.send }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { sent: string[] }).sent)).toEqual([name])

  await landProps(stack, { deck, cookie }, file, { name: "Kettle film" })
  await expect(page.getByText("Kettle film", { exact: true })).toBeVisible()
  await expect(dialog.getByRole("button", { name: words.phone.send })).toBeVisible()
  const script = `update({ target: get().shots[0].id, ground: "${filmGrounds[1]}" })`
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await expect(dialog.getByRole("button", { name: words.phone.save })).toBeVisible()
  await expect(dialog.getByRole("button", { name: words.phone.send })).toHaveCount(0)
})

test("a phone that saved a video with fast flashes hands Aira the words to calm them", async ({
  page,
  context,
  stack,
}) => {
  const { deck, cookie } = await uprightFilm(page, context, stack, 1)
  const grounds = JSON.stringify(flashGrounds)
  const script = `variables({ tempo: 190 }); for (let at = 0; at < 10; at += 1) insert({ kind: "shot", name: "Blink", beats: 0.5, ground: ${grounds}[at % 2] })`
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await expect(page.locator("[data-film-clock]")).toHaveText(/ 0:0[1-3]$/)
  await page.getByRole("button", { name: templateCopy.share, exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: filmCopy.export.phone.save }).click()
  const calm = dialog.getByRole("button", { name: filmShapeCopy.calmFlashes(1) })
  await expect(calm).toBeVisible()
  const usual = page.viewportSize()
  await page.setViewportSize({ width: 320, height: 568 })
  await expect.poll(async () => (await dialog.boundingBox())?.y).toBeGreaterThan(0)
  const everyone = dialog.getByRole("radio", { name: templateCopy.deckAccessLabels.everyone })
  await everyone.scrollIntoViewIfNeeded()
  await expect(everyone).toBeInViewport({ ratio: 1 })
  if (usual !== null) await page.setViewportSize(usual)
  await calm.click()
  await expect(dialog).toHaveCount(0)
  const composer = page.getByRole("textbox")
  await expect(composer).toHaveValue(/0:0\d\.\d.+shots? \d/)
  await expect(composer).toBeInViewport({ ratio: 1 })
  await expect(composer).toBeFocused()
  await page.keyboard.type(", please")
  await expect(composer).toHaveValue(/, please$/)
})
