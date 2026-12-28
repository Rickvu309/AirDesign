import { expect } from "@playwright/test"
import { airaCopy, airaStarters } from "../../apps/web/src/copy/aira-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { emptyFilm, newPhoto } from "./film-editor-page"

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
  await expect(page.locator("[data-film-begin]")).toBeEnabled({ timeout: 20_000 })
  await expect(page.locator("[data-film-watch]")).toBeInViewport()
  await expect(composer).toBeInViewport()
})
