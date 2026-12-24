import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { forward, signInBrowser, test } from "./api-stack"
import { landNodes, openEditor, serveOriginals, spot } from "./editor-deck"

const painted = (page: Page) =>
  page
    .locator('[data-viewed-slide] [data-node="p:1"] [data-paint="image"]')
    .first()
    .evaluate(async (layer) => {
      const url = /url\("(blob:[^"]+)"\)/.exec(getComputedStyle(layer).backgroundImage)?.[1]
      if (url === undefined) return "nothing"
      const digest = await crypto.subtle.digest("SHA-256", await (await fetch(url)).arrayBuffer())
      return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
    })
    .catch(() => "nothing")

test("a viewer whose tab is behind an edit gets the new photo, and the old one again when it comes back", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const { deckRoutes, doomRoutes, shareRoutes } = await import("../../packages/catalog/src/index.ts")
  await serveOriginals(page, stack.originals)
  const owner = await openEditor(page, context, stack)
  const stored = async (name: string) => {
    const bytes = await readFile(`tests/fixtures/logos/${name}`)
    const sha256 = createHash("sha256").update(bytes).digest("hex")
    const asked = { deck: owner.deck, bytes: bytes.length, sha256 }
    const signed = (await stack.post(deckRoutes.mediaUpload.path, asked, owner.cookie)).json as {
      readonly url: string
      readonly headers: Record<string, string>
    }
    stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
    return sha256
  }
  const [original, edited] = [await stored("jpeg-white-box.jpg"), await stored("png-margin-40.png")]
  const fills = (asset: string) => ({ fills: [{ kind: "image", asset, fit: "fill" }] })
  const repaint = async (asset: string) => {
    const { rev } = (await stack.post(doomRoutes.open.path, { deck: owner.deck }, owner.cookie)).json as { rev: number }
    const writes = [{ node: "p:1", prop: "fills", value: fills(asset).fills, base: rev }]
    const change = { once: `repaint-${asset}`, author: { kind: "person", id: "other-tab" }, writes }
    const landed = await stack.post(doomRoutes.edit.path, { deck: owner.deck, edit: change }, owner.cookie)
    expect(landed.json).toMatchObject({ ok: true })
  }
  await landNodes(stack, owner, [
    { id: "p:1", type: "shape", parent: owner.slide, props: { box: spot(160, 400, 500, 500), ...fills(original) } },
  ])
  await stack.post(shareRoutes.link.path, { deck: owner.deck, access: "everyone", role: "can-view" }, owner.cookie)

  const visitor = await browser.newContext({ ...(baseURL === undefined ? {} : { baseURL }) })
  const cookie = await stack.signIn()
  await signInBrowser(visitor, cookie)
  const viewer = await visitor.newPage()
  await forward(viewer, stack)
  await serveOriginals(viewer, stack.originals)
  let edit = async () => repaint(edited)
  await viewer.route(
    (url) => url.pathname === deckRoutes.media.path,
    async (route) => {
      const first = edit
      edit = async () => {}
      await first()
      await route.fallback()
    },
  )
  const refused = viewer.waitForResponse(
    async (answer) =>
      new URL(answer.url()).pathname === deckRoutes.media.path &&
      (answer.request().postDataJSON() as { sha256: string }).sha256 === original,
  )
  await viewer.goto(`/s/${owner.deck}`)
  expect(await (await refused).json()).toMatchObject({ ok: false, refusal: "missing" })
  await expect.poll(() => painted(viewer)).toBe(edited)

  await repaint(original)
  await expect.poll(() => painted(viewer), { timeout: 10_000 }).toBe(original)
  await visitor.close()
})
