import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { readFileSync } from "node:fs"

import { type DeckId, deckRoutes, shareRoutes, type StoredPicture } from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { unzipSync } from "fflate"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { dropMedia } from "./doom/media.js"
import { PhotoBench } from "./photo/photo-bench.js"
import { photoService, type Served } from "./photo/photo-service.js"
import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const haze = readFileSync(new URL("./photo/testing/haze.png", import.meta.url))

let stack: SharingStack
let bare: SharingStack
let service: Server
let photo: Buffer
const closers: (() => Promise<unknown>)[] = []

async function cutInTheMiddle(bytes: Buffer): Promise<Buffer> {
  const { width, height } = await sharp(bytes).metadata()
  const oval = `<svg width="${String(width)}" height="${String(height)}"><ellipse cx="50%" cy="50%" rx="25%" ry="30%"/></svg>`
  return sharp(bytes)
    .ensureAlpha()
    .composite([{ input: Buffer.from(oval), blend: "dest-in" }])
    .png()
    .toBuffer()
}

beforeAll(async () => {
  photo = await sharp(haze).resize(600, 400, { fit: "fill" }).jpeg({ quality: 92 }).toBuffer()
  service = createServer((req, res) => {
    if (req.url === "/health") return void res.end("{}")
    const pieces: Buffer[] = []
    req.on("data", (piece: Buffer) => pieces.push(piece))
    req.on("end", () => {
      void cutInTheMiddle(Buffer.concat(pieces)).then((cut) =>
        res.writeHead(200, { "content-type": "image/png" }).end(cut),
      )
    })
  })
  await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve))
  const url = `http://127.0.0.1:${String((service.address() as AddressInfo).port)}`
  stack = await sharingStack({ photoService: photoService({ url, secret: "stand-in" }) })
  bare = await sharingStack()
})

afterAll(async () => {
  await Promise.all(closers.map((close) => close()))
  await stack.close()
  await bare.close()
  service.close()
})

async function agentOf(at: SharingStack, who: Person) {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${at.base}/mcp`), { requestInit: { headers: { cookie: who.cookie } } }),
  )
  closers.push(() => client.close())
  return async (name: string, args: Record<string, unknown>) =>
    (await client.callTool({ name: `airdesign_${name}`, arguments: args })).structuredContent as Answer
}

async function opened(at = stack) {
  const owner = await at.person("photo")
  const deck = await at.deckOf(owner)
  const original = await at.upload(owner, deck, photo)
  const call = await agentOf(at, owner)
  const run = async (script: string) => {
    const answer = await call("execute", { deck, script: `const slide = get().slides[0]\n${script}` })
    return answer
  }
  const { result: id } = await run(
    `insert({ parent: slide, kind: "picture", name: "House", fill: { image: "${original}" }, box: { x: 200, y: 200, w: 900, h: 600 } })`,
  )
  const bytesOf = async (asset: string) => {
    const { rows } = await at.admin.query<{ key: string }>(
      "select key from deck.media where deck = $1 and sha256 = $2",
      [deck, asset],
    )
    return rows[0] === undefined ? undefined : at.store.objects.get(rows[0].key)
  }
  const shown = async () => (await run(`get({ target: "${id}" })`)).result.nodes[0] as Answer
  return { owner, deck, original, call, run, id: id as string, bytesOf, shown }
}

const imageOf = (node: Answer): string => JSON.stringify(node).match(/[0-9a-f]{64}/)![0]

async function averages(bytes: Uint8Array) {
  const { channels } = await sharp(bytes).stats()
  return channels.map(({ mean, stdev }) => ({ mean, stdev }))
}

describe("a photo edited through the agent's photo operation", () => {
  it("changes the picture, changes it again from the original, reads back, and undo brings each step back", async () => {
    const { call, deck, original, run, id, shown, bytesOf } = await opened()
    const lit = await run(`photo({ target: "${id}", light: "auto" })`)
    expect(lit, JSON.stringify(lit)).toMatchObject({ ok: true, result: { id, photo: { light: "auto" } } })
    const first = imageOf(await shown())
    expect(first).not.toBe(original)
    const [[before], [after]] = [await averages(photo), await averages((await bytesOf(first))!)]
    expect(after!.stdev).toBeGreaterThan(before!.stdev * 1.1)

    const turned = await run(`photo({ target: "${id}", straighten: 3 })`)
    expect(turned.result.photo).toEqual({ light: "auto", straighten: 3 })
    const second = await shown()
    expect(second.photo).toEqual({ light: "auto", straighten: 3 })
    expect(imageOf(second)).not.toBe(first)
    const { rows } = await stack.admin.query("select original from deck.media_edit where deck = $1", [deck])
    expect(rows).toEqual([{ original }, { original }])

    expect((await call("undo_run", { deck, runId: turned.runId })).ok).toBe(true)
    expect(imageOf(await shown())).toBe(first)
    expect((await shown()).photo).toEqual({ light: "auto" })
    expect((await call("undo_run", { deck, runId: lit.runId })).ok).toBe(true)
    expect(imageOf(await shown())).toBe(original)
    expect(Buffer.from((await bytesOf(original))!).equals(photo)).toBe(true)
  }, 60_000)

  it("cuts the subject out, stands it on a shadow of its own, and goes back to the original", async () => {
    const { run, id, shown, bytesOf, original } = await opened()
    const cut = await run(`photo({ target: "${id}", cutOut: true, shadow: "left" })`)
    expect(cut, JSON.stringify(cut)).toMatchObject({ ok: true, result: { photo: { cutOut: {} } } })
    const picture = sharp((await bytesOf(imageOf(await shown())))!)
    expect(await picture.metadata()).toMatchObject({ format: "png", hasAlpha: true, width: 600, height: 400 })
    const slide = (await run("get({ target: slide })")).result
    expect(slide.children.slice(-2)).toEqual([cut.result.shadow, id])
    expect(slide.layers).toContain('name="House shadow"')
    await run(`photo({ target: "${id}", original: true })`)
    expect(imageOf(await shown())).toBe(original)
    expect((await run("get({ target: slide }).layers")).result).not.toContain("House shadow")
  }, 60_000)

  it("puts the edited picture into the PDF and the PPTX", async () => {
    const { run, id, shown, bytesOf } = await opened()
    await run(`photo({ target: "${id}", light: "auto", straighten: -2 })`)
    const baked = Buffer.from((await bytesOf(imageOf(await shown())))!)
    const fileOf = async (format: string) => {
      const answer = await run(`exportDeck({ format: "${format}" })`)
      expect(answer.ok, JSON.stringify(answer)).toBe(true)
      return Buffer.from(stack.store.get(answer.exports[0].url))
    }
    const pdf = await fileOf("pdf")
    expect(pdf.includes(baked)).toBe(true)
    expect(pdf.includes(photo)).toBe(false)
    const media = Object.entries(unzipSync(await fileOf("pptx"))).filter(([name]) => name.startsWith("ppt/media/"))
    expect(media.some(([, bytes]) => baked.equals(bytes))).toBe(true)
    expect(media.some(([, bytes]) => photo.equals(bytes))).toBe(false)
  }, 60_000)

  it("keeps no picture of a script that failed, and keeps the original", async () => {
    const { run, id, deck, original, bytesOf } = await opened()
    const failed = await run(`photo({ target: "${id}", light: "auto" })\nthrow new Error("stop")`)
    expect(failed.ok).toBe(false)
    const { rows } = await stack.admin.query("select sha256 from deck.media where deck = $1", [deck])
    expect(rows).toEqual([{ sha256: original }])
    expect(await bytesOf(original)).toBeDefined()
  }, 60_000)

  it("says cutting out is not available when no photo service is set, and still sets the light", async () => {
    const { run, id } = await opened(bare)
    const cut = await run(`photo({ target: "${id}", cutOut: true })`)
    expect(cut).toMatchObject({ ok: false, refusal: "service", note: expect.stringContaining("not available") })
    expect((await run(`photo({ target: "${id}", light: "auto" })`)).ok).toBe(true)
  }, 60_000)
})

describe("the route a tab edits a photo with", () => {
  const recipe = { light: "auto", straighten: 1 }

  it("makes the same picture as the operation, always from the original", async () => {
    const { owner, deck, original, run, id, shown } = await opened()
    const first = await stack.post(deckRoutes.photo.path, { deck, sha256: original, recipe: { light: "auto" } }, owner)
    expect(first).toMatchObject({ ok: true, alpha: false, width: 600, height: 400 })
    const again = await stack.post(deckRoutes.photo.path, { deck, sha256: first.asset, recipe }, owner)
    await run(`photo({ target: "${id}", light: "auto", straighten: 1 })`)
    expect(imageOf(await shown())).toBe(again.asset)
    const back = await stack.post(deckRoutes.photo.path, { deck, sha256: again.asset, recipe: {} }, owner)
    expect(back.asset).toBe(original)
  }, 60_000)

  it("lists no edit that changed nothing, and takes one off when the picture stays the same", async () => {
    const { owner, deck, original, run, id } = await opened()
    const ask = (sha256: string, recipe: object) => stack.post(deckRoutes.photo.path, { deck, sha256, recipe }, owner)
    const read = async (sha256: string) =>
      (await stack.post(deckRoutes.photoRecipe.path, { deck, sha256 }, owner)).recipe
    const turned = await ask(original, { straighten: 2 })
    expect(turned.recipe).toEqual({ straighten: 2 })
    const faint = { exposure: 0.01 }
    const lit = await ask(turned.asset, { straighten: 2, light: faint })
    expect(lit).toMatchObject({ asset: turned.asset, recipe: { straighten: 2 } })
    expect(await read(turned.asset)).toEqual({ straighten: 2 })
    await run(`photo({ target: "${id}", straighten: 2 })`)
    const told = await run(`photo({ target: "${id}", light: { exposure: 0.01 } })`)
    expect(told.result).toMatchObject({ photo: { straighten: 2 }, note: expect.stringContaining("Nothing to change") })

    const both = await ask(original, { straighten: 3, light: faint })
    expect(await read(both.asset)).toEqual({ straighten: 3, light: faint })
    const less = await ask(both.asset, { straighten: 3 })
    expect(less).toMatchObject({ asset: both.asset, recipe: { straighten: 3 } })
    expect(await read(both.asset)).toEqual({ straighten: 3 })
  }, 60_000)

  it("answers an editor, and refuses a viewer and a stranger", async () => {
    const { owner, deck, original } = await opened()
    const [editor, viewer, stranger] = [
      await stack.person("editor"),
      await stack.person("viewer"),
      await stack.person("stranger"),
    ]
    await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)
    await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
    const asked = (who: Person) => stack.post(deckRoutes.photo.path, { deck, sha256: original, recipe }, who)
    expect((await asked(editor)).ok).toBe(true)
    for (const who of [viewer, stranger]) expect(await asked(who)).toMatchObject({ ok: false, refusal: "owner" })
  }, 60_000)

  it("reads the original and the recipe of an edited photo back, for people who can edit only", async () => {
    const { owner, deck, original } = await opened()
    const viewer = await stack.person("viewer")
    await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
    const made = await stack.post(deckRoutes.photo.path, { deck, sha256: original, recipe }, owner)
    const read = (sha256: string, who: Person) => stack.post(deckRoutes.photoRecipe.path, { deck, sha256 }, who)
    expect(await read(made.asset, owner)).toEqual({ ok: true, original, recipe })
    expect(await read(original, owner)).toEqual({ ok: true, original, recipe: {} })
    expect(await read(made.asset, viewer)).toMatchObject({ ok: false, refusal: "owner" })
  }, 60_000)

  it("keeps an original in storage while an edit of it is in the deck", async () => {
    const { owner, deck, original, bytesOf } = await opened()
    await stack.post(deckRoutes.photo.path, { deck, sha256: original, recipe }, owner)
    await dropMedia(stack.deck, deck as DeckId, [original as StoredPicture], owner.email)
    expect(await bytesOf(original)).toBeDefined()
  }, 60_000)
})

describe("a photo of a place", () => {
  const ask = {
    wide: 0.05,
    tall: 0.14,
    deep: 0.05,
    size: "monument",
    move: "still",
    ratio: 1.778,
    sun: [-135, 15],
  } as const

  async function reading(answer: object, status = 200) {
    const { owner, deck, original, bytesOf } = await opened()
    const asked: string[] = []
    const site = createServer((req, res) => {
      asked.push(req.url ?? "")
      req.resume()
      req.on("end", () =>
        res
          .writeHead(req.url === "/health" ? 200 : status, { "content-type": "application/json" })
          .end(JSON.stringify(answer)),
      )
    })
    await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve))
    closers.push(async () => site.close())
    const url = `http://127.0.0.1:${String((site.address() as AddressInfo).port)}`
    const bench = new PhotoBench(photoService({ url, secret: "stand-in" }))
    const visit = { db: stack.deck, email: owner.email, store: stack.store, stores: Number.POSITIVE_INFINITY }
    const place = () => bench.place(visit, { deck: deck as DeckId, asset: original as StoredPicture, ...ask }, 20_000)
    return { place, asked, bytesOf }
  }

  it("is read once, and its depth picture is kept with the film", async () => {
    const depth = await sharp(photo).resize(40, 30, { fit: "fill" }).png().toBuffer()
    const { place, asked, bytesOf } = await reading({
      works: true,
      props: { tall: 8 },
      depth: depth.toString("base64"),
    })
    const first = await place()
    expect(first).toMatchObject({ ok: true, works: true, props: { tall: 8 }, fresh: true })
    if (!first.ok || !first.works) throw new Error("not placed")
    expect(await bytesOf(first.depth)).toEqual(depth)
    expect(await place()).toMatchObject({ depth: first.depth, fresh: false })
    const reads = asked.filter((url) => url.startsWith("/place"))
    expect(reads).toHaveLength(1)
    expect(Object.fromEntries(new URL(reads[0]!, "http://photo").searchParams)).toEqual({
      wide: "0.05",
      tall: "0.14",
      deep: "0.05",
      size: "monument",
      move: "still",
      ratio: "1.778",
      sun: "-135,15",
    })
  }, 60_000)

  it("is refused in its own words when the photo service does not know places", async () => {
    const { place } = await reading({}, 404)
    expect(await place()).toEqual({ ok: false, refusal: "place" })
  }, 60_000)

  it("that cannot carry the product says why", async () => {
    const { place } = await reading({ works: false, why: "water", instead: null })
    expect(await place()).toEqual({ ok: true, works: false, why: "water", instead: null })
  }, 60_000)
})

describe("a photo service that answers late", () => {
  async function late() {
    const { owner, deck, original } = await opened()
    const answers: ((served: Served) => void)[] = []
    const slow = () => new Promise<Served>((resolve) => answers.push(resolve))
    const bench = new PhotoBench({ cutOut: slow, erase: slow, place: slow, split: slow, words: slow, recording: slow })
    const visit = { db: stack.deck, email: owner.email, store: stack.store, stores: Number.POSITIVE_INFINITY }
    const cut = (x: number, ms: number) =>
      bench.bake(
        visit,
        {
          deck: deck as DeckId,
          sha256: original as StoredPicture,
          recipe: { cutOut: { box: { x: x / 100, y: 0, w: 0.5, h: 0.5 } } },
        },
        ms,
      )
    return { answers, cut }
  }

  it("tells the next call why the photo failed, then asks the service again", async () => {
    const { answers, cut } = await late()
    const first = cut(0, 500)
    await expect.poll(() => answers.length, { timeout: 10_000 }).toBe(1)
    expect(await first).toMatchObject({ ok: false, refusal: "waiting" })
    answers[0]!({ ok: false, refusal: "subject" })
    expect(await cut(0, 5_000)).toMatchObject({ ok: false, refusal: "subject" })
    expect(answers).toHaveLength(1)
    const again = cut(0, 5_000)
    await expect.poll(() => answers.length, { timeout: 10_000 }).toBe(2)
    answers[1]!({ ok: false, refusal: "busy" })
    expect(await again).toMatchObject({ ok: false, refusal: "busy" })
    const retried = cut(0, 5_000)
    await expect.poll(() => answers.length, { timeout: 10_000 }).toBe(3)
    answers[2]!({ ok: false, refusal: "service" })
    expect(await retried).toMatchObject({ ok: false, refusal: "service" })
  }, 60_000)

  it("answers busy past eight photos at the service at once", async () => {
    const { answers, cut } = await late()
    for (let x = 0; x < 8; x += 1) {
      const asked = cut(x, 500)
      await expect.poll(() => answers.length, { timeout: 10_000 }).toBe(x + 1)
      expect(await asked).toMatchObject({ refusal: "waiting" })
    }
    expect(await cut(9, 1_000)).toMatchObject({ ok: false, refusal: "busy" })
    expect(answers).toHaveLength(8)
  }, 60_000)
})
