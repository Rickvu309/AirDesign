import { createHash, randomBytes } from "node:crypto"
import { deflateSync } from "node:zlib"
import { expect } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { forward, test, type Stack } from "./api-stack"

const catalog = () => import("../../packages/catalog/src/index.ts")

function chunk(kind: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(kind, "ascii"), data])
  const check = Buffer.alloc(4)
  check.writeUInt32BE(crc(body))
  return Buffer.concat([length, body, check])
}

function crc(bytes: Buffer): number {
  let value = 0xffffffff
  for (const byte of bytes) {
    value ^= byte
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  }
  return (value ^ 0xffffffff) >>> 0
}

function blankPng(side: number): Buffer {
  const head = Buffer.alloc(13)
  head.writeUInt32BE(side, 0)
  head.writeUInt32BE(side, 4)
  head[8] = 1
  head[9] = 0
  const row = Math.ceil(side / 8) + 1
  const rows = deflateSync(Buffer.alloc(row * side), { level: 9 })
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", rows),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const svgOpen = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">'
const fanOut = Array.from(
  { length: 9 },
  (_, at) => `<g id="a${String(at + 1)}">${`<use href="#a${String(at)}"/>`.repeat(10)}</g>`,
)

function hostilePictures(): Readonly<Record<string, Buffer>> {
  const bomb = blankPng(30_000)
  return {
    scripted: Buffer.from(
      `${svgOpen}<script>parent.document.title="run"</script><rect width="100" height="100" fill="red" onload="alert(1)"/><image href="https://outside.example/t.png" width="9" height="9"/></svg>`,
    ),
    fanOut: Buffer.from(
      `${svgOpen}<defs><g id="a0"><rect width="1" height="1"/></g>${fanOut.join("")}</defs><use href="#a9"/></svg>`,
    ),
    raster: bomb,
    embedded: Buffer.from(
      `${svgOpen}<image width="100" height="100" href="data:image/png;base64,${bomb.toString("base64")}"/></svg>`,
    ),
  }
}

async function plantedDeck(stack: Stack, owner: string, pictures: Readonly<Record<string, Buffer>>) {
  const { deckRoutes, doomRoutes, shareRoutes } = await catalog()
  const deck = `hostile-${randomBytes(6).toString("hex")}`
  expect((await stack.post(doomRoutes.create.path, { deck }, owner)).json.ok).toBe(true)
  const opened = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, owner)).json.fold)
  const slide = opened === undefined ? undefined : doom.slidesOf(opened)[0]
  if (slide === undefined) throw new Error("no slide")
  const writes: unknown[] = []
  const hashes: Record<string, string> = {}
  let at = doom.orderKeyBetween(null, null)
  for (const [index, [name, bytes]] of Object.entries(pictures).entries()) {
    const sha256 = createHash("sha256").update(bytes).digest("hex")
    hashes[name] = sha256
    const signed = (await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: bytes.length, sha256 }, owner))
      .json as { readonly url: string; readonly headers: Record<string, string> }
    stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
    const node = `p:${String(index + 1)}`
    const box = { x: 100 + index * 420, y: 200, w: 400, h: 400, rotation: 0, flipH: false, flipV: false }
    writes.push(
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: slide.id, at } },
      { node, prop: "box", value: box },
      { node, prop: "fills", value: [{ kind: "image", asset: sha256, fit: "fill" }] },
    )
    at = doom.orderKeyBetween(at, null)
  }
  const edit = { once: `planted-${deck}`, author: { kind: "person", id: "tab" }, writes }
  expect((await stack.post(doomRoutes.edit.path, { deck, edit }, owner)).json.ok).toBe(true)
  const link = { deck, access: "everyone", role: "can-view" }
  expect((await stack.post(shareRoutes.link.path, link, owner)).json.ok).toBe(true)
  return { deck, hashes }
}

test("a signed-out guest's tab stays quick on a deck whose pictures were planted to hang it", async ({
  browser,
  baseURL,
  stack,
}) => {
  test.setTimeout(60_000)
  const { guestRoutes } = await catalog()
  const owner = await stack.signIn()
  const pictures = hostilePictures()
  expect(pictures.raster!.length).toBeLessThan(200_000)
  expect(pictures.fanOut!.length).toBeLessThan(2_000)
  const { deck, hashes } = await plantedDeck(stack, owner, pictures)
  const context = await browser.newContext({ ...(baseURL === undefined ? {} : { baseURL }) })
  const visitor = await context.newPage()
  await forward(visitor, stack)
  const answers = new Map<string, { readonly status: number; readonly body: string }>()
  visitor.on("response", (response) => {
    const url = new URL(response.url())
    if (url.pathname !== guestRoutes.media.path) return
    void response.body().then(
      (body) => answers.set(url.searchParams.get("sha256") ?? "", { status: response.status(), body: body.toString() }),
      () => answers.set(url.searchParams.get("sha256") ?? "", { status: response.status(), body: "" }),
    )
  })
  const started = Date.now()
  await visitor.goto(`/s/${deck}`)
  await expect(visitor.locator('[data-present-page="stage"]')).toBeVisible()
  await expect.poll(() => answers.size).toBe(4)
  const asked = Date.now()
  expect(await visitor.evaluate(() => document.title)).not.toBe("run")
  expect(Date.now() - asked).toBeLessThan(1_000)
  expect(Date.now() - started).toBeLessThan(20_000)
  const answered = (name: string) => answers.get(hashes[name] ?? "")
  expect(answered("scripted")?.status).toBe(200)
  expect(answered("scripted")?.body).not.toMatch(/script|onload|outside\.example/)
  for (const name of ["fanOut", "raster", "embedded"]) expect([name, answered(name)?.status]).toEqual([name, 404])
  const cdp = await context.newCDPSession(visitor)
  const metrics = (await cdp.send("Performance.enable"), await cdp.send("Performance.getMetrics")).metrics
  const heap = metrics.find((metric) => metric.name === "JSHeapUsedSize")?.value ?? 0
  expect(heap).toBeLessThan(200_000_000)
  await context.close()
})
