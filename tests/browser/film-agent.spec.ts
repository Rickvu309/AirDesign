import { expect } from "@playwright/test"
import { test } from "./api-stack"
import { apart, blue, green, openFilm, opened, shot, showsGround } from "./film-editor-page"
import { filmGrounds } from "./film-editor-art"

type Block = { readonly type: string; readonly data?: string; readonly text?: string }

test("an agent adds a shot to an open film, sees four moments of it from that tab, and can take it back", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  const cookie = (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join("; ")
  await page.goto(`/s/${deck}`)
  await opened(page)
  await showsGround(page, blue)
  const run = (script: string): Promise<readonly Block[]> =>
    stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  const [landed] = await run(
    `insert({ kind: "shot", name: "Alone", beats: 1, actors: [{ photo: "box", form: "print", size: 0.5 }], ground: "${filmGrounds[1]}", after: null })`,
  )
  await expect(shot(page, "Alone")).toBeVisible()
  const blocks = await run(`screenshot({ target: get().shots[0].id })`)
  const picture = blocks.find(({ type }) => type === "image")
  const corners = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob())
    const canvas = new OffscreenCanvas(image.width, image.height)
    const pen = canvas.getContext("2d")!
    pen.drawImage(image, 0, 0)
    const at = (x: number, y: number) => [...pen.getImageData(x, y, 1, 1).data].slice(0, 3)
    return [at(8, 8), at(image.width - 9, 8), at(8, image.height - 9), at(image.width - 9, image.height - 9)]
  }, picture?.data ?? "")
  for (const corner of corners) expect(apart(corner, green)).toBeLessThan(48)
  const { runId } = JSON.parse(landed?.text ?? "{}") as { readonly runId?: string }
  await stack.toolBlocks("airdesign_undo_run", { deck, runId }, cookie)
  await expect(shot(page, "Alone")).toHaveCount(0)
})
