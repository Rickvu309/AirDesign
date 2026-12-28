import { createHash } from "node:crypto"
import { expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import * as doom from "../../packages/doom/src/index.ts"
import { test } from "./api-stack"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { openFilm, opened, scripted } from "./film-editor-page"

const rate = 8000
const quiet = 4
const words = filmCopy.sound

function song(seconds: number): Buffer {
  const bytes = Buffer.alloc(44 + seconds * rate * 2)
  bytes.write("RIFF", 0)
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.write("WAVEfmt ", 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(rate, 24)
  bytes.writeUInt32LE(rate * 2, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write("data", 36)
  bytes.writeUInt32LE(seconds * rate * 2, 40)
  for (let at = 0; at < seconds * rate; at++) {
    const [time, loud] = [at / rate, at < quiet * rate ? 0.02 : 0.6]
    const beat = Math.exp(-6 * (time % 0.5))
    bytes.writeInt16LE(Math.round(32000 * loud * beat * Math.sin(2 * Math.PI * 220 * time)), 44 + at * 2)
  }
  return bytes
}

const dropSong = (page: Page, name: string, types: readonly string[]) =>
  page.locator("[data-film-stage]").evaluate(
    (stage, [bytes, name, types]) => {
      const dataTransfer = new DataTransfer()
      const file = new File([Uint8Array.from(atob(bytes), (each) => each.charCodeAt(0))], name, { type: "audio/wav" })
      dataTransfer.items.add(file)
      for (const type of types)
        stage.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }))
    },
    [song(20).toString("base64"), name, types] as const,
  )

test("a song dropped on the video takes the place of its music from its good part, one undo takes it back, and so does Take out", async ({
  page,
  context,
  stack,
}) => {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  const cookie = (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join("; ")
  const stored = async () => {
    const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
    return doom.songsOf(doom.propOf(doom.deckNode(view), "film")).map(([, { name, from }]) => ({ name, from }))
  }
  await page.goto(`/s/${deck}`)
  await opened(page)
  const speaker = page.getByRole("button", { name: words.mute, exact: true })
  const panel = page.getByRole("dialog", { name: words.name })
  await speaker.hover()
  await expect(panel.getByRole("button", { name: words.own })).toBeVisible()
  await page.getByLabel(words.ownFile, { exact: true }).setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("notes"),
  })
  await expect(page.getByText(words.refused.type)).toBeVisible()
  await page.mouse.move(400, 200)

  await dropSong(page, "Spring_launch.wav", ["dragenter", "dragover"])
  await expect(page.getByText(words.drop)).toBeVisible()
  await dropSong(page, "Spring_launch.wav", ["drop"])
  await expect(page.getByText(words.taken("Spring launch"))).toBeVisible({ timeout: 20_000 })
  await expect.poll(stored).toEqual([{ name: "Spring launch", from: expect.closeTo(quiet, 0) }])
  await speaker.hover()
  await expect(panel.getByText("Spring launch", { exact: true })).toBeVisible()
  await page.mouse.move(400, 200)
  await expect(panel).toBeHidden()

  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(stored).toEqual([])
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(stored).toHaveLength(1)
  await speaker.hover()
  await panel.getByRole("button", { name: words.takeOut }).click()
  await expect(panel.getByRole("button", { name: words.own })).toBeVisible()
  await expect.poll(stored).toEqual([])
})

test("adding a song can be stopped, which leaves the music as it was, and the keyboard stays on its button", async ({
  page,
  context,
  stack,
}) => {
  const { deckRoutes } = await import("../../packages/catalog/src/index.ts")
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  let asked = 0
  await page.route(`**${deckRoutes.filmUpload.path}`, () => void (asked += 1))
  await dropSong(page, "Spring_launch.wav", ["drop"])
  await expect.poll(() => asked).toBe(1)
  const speaker = page.getByRole("button", { name: words.mute, exact: true })
  const panel = page.getByRole("dialog", { name: words.name })
  await speaker.focus()
  await page.keyboard.press("ArrowUp")
  await expect(panel.getByText(words.adding("Spring launch"))).toBeVisible()
  await panel.getByRole("button", { name: words.stop }).press("Enter")
  await expect(panel.getByRole("button", { name: words.own })).toBeFocused()
  await expect(page.getByText(words.taken("Spring launch"))).toHaveCount(0)
  await expect(page.getByText(words.refused.unsent)).toHaveCount(0)
})

test("a song given to Aira's message box is hers to use, and she makes it the video's music", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(`/s/${deck}`)
  await opened(page)
  const side = page.locator("[data-editor-panel]")
  const bytes = song(20)
  await side
    .locator("input[type=file]")
    .setInputFiles({ name: "Spring_launch.wav", mimeType: "audio/wav", buffer: bytes })
  await expect(page.getByText(words.rights)).toBeVisible({ timeout: 20_000 })
  await expect(side.getByLabel(airaCopy.attachedFiles).getByText("Spring_launch.wav")).toBeVisible()
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const own = JSON.stringify({ sha256, bytes: bytes.length, name: "Spring launch" })
  stack.aira(scripted("toolu_song", { deck, summary: "Song", script: `variables({ song: ${own} })` }), {
    name: "scripted-text.sse",
    fill: { text: JSON.stringify("Your song plays now.") },
  })
  await side.getByRole("textbox").fill("Use this")
  await side.getByRole("textbox").press("Enter")
  await expect(side.getByText("Your song plays now.")).toBeVisible({ timeout: 20_000 })
  await page.getByRole("button", { name: words.mute, exact: true }).hover()
  const panel = page.getByRole("dialog", { name: words.name })
  await expect(panel.getByText("Spring launch", { exact: true })).toBeVisible()
})
