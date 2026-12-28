import { createHash, randomBytes } from "node:crypto"
import {
  creatorRoutes,
  type DeckId,
  deckRoutes,
  doomRoutes,
  formatHeader,
  guestCardPath,
  guestCardPicturePath,
  guestFoldPath,
  guestMediaPath,
  shareRoutes,
  templateMediaPath,
  templateRoutes,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { filmMaterial, filmShot, movieFile, seededDraw, shotWrites, wavFile } from "@airdesign/doom/testing"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import sharp from "sharp"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { ask } from "./testing/harness.js"
import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let reader: Person

beforeAll(async () => {
  stack = await sharingStack({ draw: seededDraw(7) })
  owner = await stack.person("filmowner")
  reader = await stack.person("filmreader")
})

afterAll(async () => {
  await stack.close()
})

const named = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const voice = wavFile({ seconds: 1 })
const video = movieFile([{ role: "vide", codec: "avc1", seconds: 4 }])
const spare = movieFile([{ role: "vide", codec: "avc1", seconds: 5 }])
const entry = (name: string, value: unknown) => ({ node: startIds.deck, prop: `film.${name}`, value })
const from = (bytes: Uint8Array) => ({ ...filmMaterial("0"), from: { media: named(bytes) } })
const [shown, block, shownBlock] = ["s:9", "f:1", "f:9"].map(doom.nodeId) as [doom.NodeId, doom.NodeId, doom.NodeId]

async function film(): Promise<string> {
  const deck = `film${randomBytes(6).toString("hex")}`
  await createDoom(stack.deck, { deck: deck as DeckId }, owner.email, { product: "motion" })
  for (const bytes of [voice, video, spare]) {
    const asked = { deck, bytes: bytes.length, sha256: named(bytes) }
    const signed = await stack.post(deckRoutes.filmUpload.path, asked, owner)
    stack.store.put(signed.url, bytes, signed.headers)
    expect(await stack.post(deckRoutes.filmKeep.path, { deck, sha256: named(bytes) }, owner)).toMatchObject({
      ok: true,
    })
  }
  const drawn = shotWrites(startIds.row, startIds.slide, block, filmShot("screen")).slice(2)
  expect(
    await stack.edit(owner, deck, [
      entry("bpm", 128),
      entry("material.kite", { ...from(video), name: "Acme kite.mp4" }),
      entry("material.spare", { ...from(spare), name: "Acme spare.mp4" }),
      entry("material.screen", { ...filmMaterial("0"), from: { shot: shown, beat: 1 } }),
      entry("track.voice", { name: "Boss take 3.wav", media: named(voice), at: 0, gain: 1 }),
      ...drawn,
      ...shotWrites(startIds.row, shown, shownBlock, filmShot("kite")),
      { node: shown, prop: "skipped", value: true },
    ] as never),
  ).toMatchObject({ ok: true })
  return deck
}

const linked = (deck: string, access: "restricted" | "everyone") =>
  stack.post(shareRoutes.link.path, { deck, access, role: "can-view" }, owner)
const shots = (view: doom.Doom) =>
  doom.slidesOf(view).map((slide) => {
    const at = doom.descendantsOf(view, slide.id).flatMap((node) => doom.shotOf(node) ?? [])
    return at.map((shot) => ({ ...shot, word: { ...shot.word, text: "" }, actors: shot.actors.length }))
  })
const filmOf = (view: doom.Doom) =>
  doom.propOf(doom.deckNode(view), "film") as unknown as Readonly<Record<string, { from: any; media?: string }>>

it("lets a signed-out guest play a film: its shots, materials, sound and video, and no name of a file", async () => {
  const deck = await film()
  await linked(deck, "everyone")
  const answer = await ask(stack.base, "GET", guestFoldPath(deck))
  const view = doom.readFold((answer.json as Answer).fold)!
  const held = filmOf(view)
  expect(Object.keys(held).sort()).toEqual(["bpm", "material.1", "material.2", "track.1"])
  const screen = held["material.2"]!.from.shot as doom.NodeId
  expect(doom.propOf(view.nodes.get(screen), "skipped")).toBe(true)
  expect(shots(view).flat()).toHaveLength(2)
  for (const leak of ["Acme", "Boss", "kite", "spare", named(spare), owner.email])
    expect(answer.text).not.toContain(leak)

  const media = (bytes: Uint8Array) =>
    fetch(`${stack.base}${guestMediaPath(deck, named(bytes))}`, { redirect: "manual" })
  for (const bytes of [voice, video]) {
    const sent = await media(bytes)
    expect([sent.status, sent.headers.get("cache-control")]).toEqual([302, "no-store"])
    expect(stack.store.get(sent.headers.get("location")!)).toEqual(bytes)
  }
  expect((await media(spare)).status).toBe(404)
  await stack.edit(owner, deck, [entry("track.voice", null)] as never)
  expect((await media(voice)).status).toBe(404)
  await linked(deck, "restricted")
  expect((await media(video)).status).toBe(404)
})

const card = doom.nodeId("c:1")
const [second, plain] = ["s:8", "c:8"].map(doom.nodeId) as [doom.NodeId, doom.NodeId]
const painted = (asset: string) => [{ kind: "image", asset, fit: "fill" }]
const drawnRect = (node: doom.NodeId, slide: doom.NodeId) => [
  { node: slide, prop: "timing", value: { beats: 4 } },
  { node, prop: "type", value: "shape" },
  { node, prop: "parent", value: { id: slide, at: doom.orderKeyBetween(null, null) } },
  { node, prop: "box", value: { x: 400, y: 200, w: 900, h: 600, rotation: 0, flipH: false, flipV: false } },
  { node, prop: "geometry", value: { kind: "rect" } },
  { node, prop: "fills", value: [{ kind: "solid", color: { var: "text" } }] },
]

async function layeredFilm(): Promise<string> {
  const deck = `layers${randomBytes(6).toString("hex")}`
  await createDoom(stack.deck, { deck: deck as DeckId }, owner.email, { product: "motion", name: "Umfell launch" })
  expect(await stack.edit(owner, deck, drawnRect(card, startIds.slide) as never)).toMatchObject({ ok: true })
  return deck
}

const cardOf = async (deck: string) => (await ask(stack.base, "GET", guestCardPath(deck))).json as Answer
const nameSize = { width: 1280, height: 672 }
const pictureOf = (deck: string) => fetch(`${stack.base}${guestCardPicturePath(deck, 1)}`)

async function inkOf(deck: string) {
  const sent = await pictureOf(deck)
  const picture = sharp(Buffer.from(await sent.arrayBuffer()))
  const { width, height } = await picture.metadata()
  const words = await picture.extract({ left: 60, top: 280, width: 900, height: 140 }).greyscale().stats()
  expect(words.channels[0]!.min).toBeLessThan(60)
  expect(words.channels[0]!.max).toBeGreaterThan(240)
  return { width, height }
}

it("gives a chat the name and a picture of a film anyone with the link can open, and of nothing else", async () => {
  const deck = await layeredFilm()
  expect(await cardOf(deck)).toMatchObject({ ok: false, refusal: "deck" })
  expect((await pictureOf(deck)).status).toBe(404)
  await linked(deck, "everyone")
  expect(await cardOf(deck)).toMatchObject({
    ok: true,
    name: "Umfell launch",
    picture: { width: 1280, height: 720 },
  })
  const sent = await pictureOf(deck)
  expect([sent.status, sent.headers.get("content-type")]).toEqual([200, "image/jpeg"])
  expect(sent.headers.get("x-robots-tag")).toContain("noindex")
  const picture = sharp(Buffer.from(await sent.arrayBuffer()))
  expect(await picture.metadata()).toMatchObject({ width: 1280, height: 720 })
  const inside = await picture.extract({ left: 400, top: 250, width: 300, height: 150 }).toBuffer()
  const { dominant } = await sharp(inside).stats()
  expect(Math.max(dominant.r, dominant.g, dominant.b)).toBeLessThan(80)
  await linked(deck, "restricted")
  expect((await pictureOf(deck)).status).toBe(404)

  await stack
    .post(deckRoutes.filmUpload.path, { deck, bytes: video.length, sha256: named(video) }, owner)
    .then((signed) => stack.store.put(signed.url, video, signed.headers))
  await stack.post(deckRoutes.filmKeep.path, { deck, sha256: named(video) }, owner)
  await linked(deck, "everyone")
  expect(
    await stack.edit(owner, deck, [{ node: card, prop: "fills", value: painted(named(video)), base: 2 }] as never),
  ).toMatchObject({
    ok: true,
  })
  expect(await cardOf(deck)).toMatchObject({ ok: true, name: "Umfell launch", picture: nameSize })
  expect(await inkOf(deck)).toEqual(nameSize)
  const after = [
    { node: second, prop: "type", value: "slide" },
    { node: second, prop: "parent", value: { id: startIds.row, at: "b00" } },
    ...drawnRect(plain, second),
  ]
  expect(await stack.edit(owner, deck, after as never)).toMatchObject({ ok: true })
  expect(await cardOf(deck)).toMatchObject({ ok: true, picture: { width: 1280, height: 720 } })
  expect((await pictureOf(deck)).status).toBe(200)

  const empty = `empty${randomBytes(6).toString("hex")}`
  await createDoom(stack.deck, { deck: empty as DeckId }, owner.email, { product: "motion" })
  await linked(empty, "everyone")
  expect(await cardOf(empty)).toMatchObject({ ok: true, picture: null })
  const typed = [{ node: startIds.deck, prop: "name", value: "Zonelap\nlaunch" }]
  expect(await stack.edit(owner, empty, typed as never)).toMatchObject({ ok: true })
  expect(await cardOf(empty)).toMatchObject({ ok: true, picture: nameSize })
  expect(await inkOf(empty)).toEqual(nameSize)
  const photos = await film()
  await linked(photos, "everyone")
  expect(await cardOf(photos)).toMatchObject({ ok: true, picture: null })
  expect((await pictureOf(photos)).status).toBe(404)
  const slides = await stack.deckOf(owner)
  await linked(slides, "everyone")
  expect(await cardOf(slides)).toMatchObject({ ok: false, refusal: "deck" })
})

async function templateOf(deck: string): Promise<string> {
  const made = await stack.post(templateRoutes.make.path, { deck, keepImages: true }, owner)
  expect(made).toMatchObject({ ok: true })
  const { template } = made.template as { template: string }
  const published = await stack.post(templateRoutes.publish.path, { template, visibility: "community" }, owner)
  expect(published).toMatchObject({ ok: true })
  return template
}

it("copies a film's template back into a film with the same shots, values, sound and video", async () => {
  const deck = await film()
  const template = await templateOf(deck)
  const media = await fetch(`${stack.base}${templateMediaPath(template, named(video))}`, {
    redirect: "manual",
    headers: { cookie: reader.cookie },
  })
  expect(stack.store.get(media.headers.get("location")!)).toEqual(video)
  const preview = await stack.post(templateRoutes.preview.path, { template }, reader)
  expect(shots(doom.readFold(preview.fold)!).flat()).toHaveLength(2)

  const used = await stack.post(templateRoutes.use.path, { template }, reader)
  const opened = async (id: string, who: Person) =>
    doom.readFold((await stack.post(doomRoutes.open.path, { deck: id }, who)).fold)!
  const [before, after] = [await opened(deck, owner), await opened(used.deck as string, reader)]
  expect(doom.deckProduct(after)).toBe("motion")
  expect(shots(after)).toEqual(shots(before))
  expect([...doom.filmMedia(after)].sort()).toEqual([named(voice), named(video)].sort())
  expect(filmOf(after)).toMatchObject({ bpm: 128, "track.1": { media: named(voice), at: 0, gain: 1 } })
  const { rows } = await stack.admin.query<{ kind: string }>(
    "select film ->> 'kind' as kind from deck.media where deck = $1 order by 1",
    [used.deck],
  )
  expect(rows.map(({ kind }) => kind)).toEqual(["sound", "video"])
  const read = await stack.post(deckRoutes.media.path, { deck: used.deck, sha256: named(video) }, reader)
  expect(stack.store.get(read.url)).toEqual(video)
})

it("keeps a film's files in a template an agent makes without saying so, and leaves them out when it does", async () => {
  const deck = await film()
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
  const filesOf = async (script: string) => {
    const made = (await client.callTool({ name: "airdesign_execute", arguments: { script, deck } }))
      .structuredContent as Answer
    const copy = await stack.post(doomRoutes.open.path, { deck: made.result.template.deck }, owner)
    return [...doom.filmMedia(doom.readFold(copy.fold)!)].sort()
  }
  expect(await filesOf("makeTemplate({})")).toEqual([named(voice), named(video)].sort())
  expect(await filesOf("makeTemplate({ keepImages: false })")).toEqual([])
  await client.close()
})

it("stores a film's files under names that say nothing of the person", async () => {
  const deck = await film()
  const used = await stack.post(templateRoutes.use.path, { template: await templateOf(deck) }, reader)
  const { rows } = await stack.admin.query<{ key: string }>("select key from deck.media where deck = any($1)", [
    [deck, used.deck],
  ])
  expect(rows).toHaveLength(5)
  const people = [owner, reader].map(({ email }) => createHash("sha256").update(email).digest("hex"))
  for (const { key } of rows) expect(people.some((person) => key.includes(person))).toBe(false)
})

it("shows a film's template only to a tab that can read it", async () => {
  const template = await templateOf(await film())
  const asked = async (path: string, body: object, format: string) => {
    const reply = await fetch(`${stack.base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie, [formatHeader]: format },
      body: JSON.stringify(body),
    })
    return (await reply.json()) as Answer
  }
  const [{ handle }] = (await stack.admin.query("select handle from session.account where email = $1", [owner.email]))
    .rows as [{ handle: string }]
  for (const [format, shows] of [
    ["17", true],
    ["12", false],
  ] as const) {
    const community = await asked(templateRoutes.list.path, { scope: "community" }, format)
    const mine = await asked(templateRoutes.list.path, { scope: "mine" }, format)
    const creator = await asked(creatorRoutes.profile.path, { handle }, format)
    for (const { templates } of [community, mine, creator])
      expect((templates as { template: string }[]).some((each) => each.template === template)).toBe(shows)
    expect((community.products as string[]).includes("motion")).toBe(shows)
  }
  for (const { path } of [templateRoutes.get, templateRoutes.preview, templateRoutes.published])
    expect((await asked(path, { template }, "12")).format).toBe(17)
})

it("shows a chat the film's name for a while after its picture could not be drawn", async () => {
  const deck = await layeredFilm()
  await linked(deck, "everyone")
  const lost = await stack.upload(owner, deck)
  expect(
    await stack.edit(owner, deck, [{ node: card, prop: "fills", value: painted(lost), base: 2 }] as never),
  ).toMatchObject({ ok: true })
  stack.store.objects.clear()
  expect(await cardOf(deck)).toMatchObject({ ok: true, picture: { width: 1280, height: 720 } })
  expect(await inkOf(deck)).toEqual(nameSize)
  expect(await cardOf(deck)).toMatchObject({ ok: true, name: "Umfell launch", picture: nameSize })
})
