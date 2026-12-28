import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect } from "@playwright/test"
import { forward, test } from "./api-stack"
import { landOffScreen, openEditor, savedSlides, spot } from "./editor-deck"

const files = ["lighthouse-at-dusk", "groynes-at-dusk", "groynes-in-surf", "cliff-beach"]

for (const link of ["present", "guest"] as const)
  test(`a signed-out visitor on a ${link} link sees a small copy first, and gets the next two slides' photos once this slide has its own, each once`, async ({
    page,
    context,
    stack,
    browser,
    baseURL,
  }) => {
    const { deckRoutes, guestRoutes, presentPagePath, presentRoutes, shareRoutes } =
      await import("../../packages/catalog/src/index.ts")
    const owner = await openEditor(page, context, stack)
    const script = files.slice(1).map(() => 'insert({ kind: "slide" })')
    await stack.toolBlocks("airdesign_execute", { deck: owner.deck, script: script.join("\n") }, owner.cookie)
    const slides = await savedSlides(stack, owner)
    const photos: string[] = []
    for (const [at, slide] of slides.entries()) {
      const bytes = await readFile(`tests/browser/fixtures/${String(files[at])}.jpg`)
      const sha256 = createHash("sha256").update(bytes).digest("hex")
      const asked = { deck: owner.deck, bytes: bytes.length, sha256 }
      const signed = (await stack.post(deckRoutes.mediaUpload.path, asked, owner.cookie)).json as {
        readonly url: string
        readonly headers: Record<string, string>
      }
      stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
      const recolor = at === 2 ? { recolor: { var: "text2" } } : {}
      const fills = [{ kind: "image", asset: sha256, fit: "fill", ...recolor }]
      const props = { box: spot(160, 200, 900, 600), fills }
      await landOffScreen(stack, owner, [{ id: `p:${String(at)}`, type: "shape", parent: slide, props }])
      photos.push(sha256)
    }
    const access = { deck: owner.deck, access: "everyone", role: "can-view" }
    expect((await stack.post(shareRoutes.link.path, access, owner.cookie)).json.ok).toBe(true)
    const shown = (await stack.post(presentRoutes.link.path, { deck: owner.deck, on: true }, owner.cookie)).json
    const visitor = await (await browser.newContext(baseURL === undefined ? {} : { baseURL })).newPage()
    await forward(visitor, stack)
    const asked: number[] = []
    const copies: number[] = []
    let open = () => {}
    const opened = new Promise<void>((done) => {
      open = done
    })
    const media = [presentRoutes.media.path, guestRoutes.media.path] as readonly string[]
    await visitor.route(
      (url) => media.includes(url.pathname),
      async (route) => {
        const query = new URL(route.request().url()).searchParams
        const at = photos.indexOf(query.get("sha256") ?? "")
        if (query.has("size")) copies.push(at)
        else asked.push(at)
        if (at === 0 && !query.has("size")) await opened
        await route.fallback()
      },
    )
    const painted = (photo = "") =>
      visitor.evaluate(async (wanted) => {
        const frame = () => new Promise((done) => requestAnimationFrame(done))
        while (document.querySelector(`[data-paint="image"][style*='${wanted}']`) === null) await frame()
        await frame()
        await frame()
      }, photo)
    try {
      await visitor.goto(link === "present" ? presentPagePath(String(shown.token)) : `/s/${owner.deck}`)
      await painted(`${String(photos[0])}&size=card`)
      await visitor.evaluate(() => document.fonts.ready)
      expect(asked).toEqual([0])
      open()
      await painted(`${String(photos[0])}"`)
      await expect.poll(() => asked).toEqual([0, 1, 2])
      await visitor.keyboard.press("ArrowRight")
      await expect.poll(() => asked).toEqual([0, 1, 2, 3])
      await visitor.keyboard.press("ArrowRight")
      await painted(photos[2])
      await visitor.keyboard.press("ArrowRight")
      await painted(photos[3])
      expect(asked).toEqual([0, 1, 2, 3])
      expect(copies).toEqual([...new Set(copies)])
    } finally {
      open()
      await visitor.context().close()
    }
  })
