import { type DeckId, deckRoutes, doomRoutes, mediaViewPath, shareRoutes, storedPicture } from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { agentHost } from "./doom/agent-host.js"
import { doomViewHost } from "./doom/doom-route.js"
import { startIds } from "./doom/doom-start.js"
import { ask } from "./testing/harness.js"
import { heldQueries } from "./testing/held-queries.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let editor: Person
let viewer: Person
let passer: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  editor = await stack.person("editor")
  viewer = await stack.person("viewer")
  passer = await stack.person("passer")
})

afterAll(async () => {
  await stack.close()
})

let shade = 0
const photo = () =>
  sharp({ create: { width: 40, height: 20, channels: 3, background: { r: (shade += 1), g: 80, b: 120 } } })
    .png()
    .toBuffer()

const image = (asset: string, extra: object = {}) => [{ kind: "image", asset, fit: "fill", ...extra }]

async function write(deck: string, writes: readonly object[]): Promise<void> {
  const { rev } = await stack.post(doomRoutes.open.path, { deck }, owner)
  const landed = await stack.edit(owner, deck, writes.map((each) => ({ base: rev, ...each })) as never)
  expect(landed, JSON.stringify(landed)).toMatchObject({ ok: true })
}

const paint = (deck: string, node: string, asset: string, extra?: object) =>
  write(deck, [{ node, prop: "fills", value: image(asset, extra) }])

async function sharedPhoto() {
  const deck = await stack.deckOf(owner)
  await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)
  await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
  await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
  const original = await stack.upload(owner, deck, await photo())
  const edited = await stack.upload(owner, deck, await photo())
  expect((await stack.paintImage(owner, deck, "p:1", original)).ok).toBe(true)
  return { deck, original, edited }
}

type Read = (who: Person, deck: string, sha256: string) => Promise<boolean>

const downloads: Read = async (who, deck, sha256) => {
  const answer = await stack.post(deckRoutes.media.path, { deck, sha256 }, who)
  if (answer.ok !== true) expect(answer).toEqual({ ok: false, refusal: "missing" })
  return answer.ok === true
}
const views: Read = async (who, deck, sha256) =>
  (await ask(stack.base, "GET", mediaViewPath(deck, sha256), undefined, who.cookie)).status === 200
const chatViews: Read = async (who, deck, sha256) => {
  const options = { deck: stack.deck, originals: stack.store } as unknown as Parameters<typeof doomViewHost>[0]
  return ((await doomViewHost(options, who.email).media({ deck, sha256 })) as { ok: boolean }).ok
}
const agentOf = (who: Person) =>
  agentHost({ deck: stack.deck, email: who.email, originals: stack.store } as unknown as Parameters<
    typeof agentHost
  >[0])
const agentTraces: Read = async (who, deck, sha256) =>
  (await agentOf(who).traceImage!(deck as DeckId, storedPicture(sha256), 32)) !== undefined
const agentNames: Read = async (who, deck, sha256) =>
  (await agentOf(who).images!(deck as DeckId, [sha256])).get(sha256)?.ok === true
const agentModels: Read = async (who, deck, sha256) =>
  (await agentOf(who).models!.read(deck as DeckId, [sha256])).has(sha256)

const doors: readonly (readonly [string, Read])[] = [
  ["the download address", downloads],
  ["the media view", views],
  ["the chat view's picture tool", chatViews],
  ["an agent's trace", agentTraces],
  ["an agent's picture by name", agentNames],
  ["an agent's stored model", agentModels],
]

describe.each(doors)("%s", (_door, reads) => {
  it("shows a viewer only the photo the deck shows now, and an owner or editor every one it holds", async () => {
    const { deck, original, edited } = await sharedPhoto()
    for (const who of [owner, editor, viewer, passer]) expect(await reads(who, deck, original)).toBe(true)
    expect(await reads(viewer, deck, edited)).toBe(false)
    await paint(deck, "p:1", edited)
    for (const who of [viewer, passer]) {
      expect(await reads(who, deck, edited)).toBe(true)
      expect(await reads(who, deck, original)).toBe(false)
    }
    for (const who of [owner, editor])
      for (const sha256 of [original, edited]) expect(await reads(who, deck, sha256)).toBe(true)
    await paint(deck, "p:1", original)
    expect(await reads(viewer, deck, original)).toBe(true)
    expect(await reads(viewer, deck, edited)).toBe(false)
  }, 60_000)
})

describe("the photos a viewer may read", () => {
  it("leave out an old photo whose name the deck's history still tells the viewer", async () => {
    const { deck, original, edited } = await sharedPhoto()
    await paint(deck, "p:1", edited)
    const history = await stack.post(doomRoutes.since.path, { deck, rev: 0 }, viewer)
    expect(JSON.stringify(history.edits)).toContain(original)
    for (const [, reads] of doors) expect(await reads(viewer, deck, original)).toBe(false)
  })

  it("leave out a deleted layer, a hidden one, one in a hidden frame and a paint turned off", async () => {
    const { deck, original, edited } = await sharedPhoto()
    const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false }
    await write(deck, [
      { node: "g:1", prop: "type", value: "frame" },
      { node: "g:1", prop: "parent", value: { id: startIds.slide, at: orderKeyBetween(null, null) } },
      { node: "g:1", prop: "box", value: box },
      { node: "p:1", prop: "parent", value: { id: "g:1", at: orderKeyBetween(null, null) } },
    ])
    expect(await downloads(viewer, deck, original)).toBe(true)
    for (const [gone, back] of [
      [
        { node: "g:1", prop: "hidden", value: true },
        { node: "g:1", prop: "hidden", value: false },
      ],
      [
        { node: "p:1", prop: "hidden", value: true },
        { node: "p:1", prop: "hidden", value: false },
      ],
      [
        { node: "p:1", prop: "fills", value: image(original, { visible: false }) },
        { node: "p:1", prop: "fills", value: image(original) },
      ],
    ] as const) {
      await write(deck, [gone])
      expect([gone, await downloads(viewer, deck, original)]).toEqual([gone, false])
      await write(deck, [back])
      expect([back, await downloads(viewer, deck, original)]).toEqual([back, true])
    }
    await write(deck, [{ node: "p:1", prop: "strokes", value: image(edited) }])
    expect(await downloads(viewer, deck, edited)).toBe(true)
    await write(deck, [{ node: startIds.slide, prop: "skipped", value: true }])
    expect(await downloads(viewer, deck, original)).toBe(true)
    await write(deck, [{ node: "g:1", prop: "parent", value: null }])
    for (const sha256 of [original, edited]) expect(await downloads(viewer, deck, sha256)).toBe(false)
  })

  it("include the stored model of a 3D figure the deck shows, until the figure is hidden", async () => {
    const { deck, edited: model } = await sharedPhoto()
    const parts = [{ name: "Case", shape: { kind: "solid", cut: [{ kind: "mesh", stored: model }] } }]
    await write(deck, [
      { node: "g:1", prop: "type", value: "frame" },
      { node: "g:1", prop: "parent", value: { id: startIds.slide, at: orderKeyBetween(null, null) } },
      { node: "g:1", prop: "origin", value: { block: "figure", props: { parts } } },
    ])
    expect(await agentModels(viewer, deck, model)).toBe(true)
    expect(await downloads(viewer, deck, model)).toBe(true)
    await write(deck, [{ node: "g:1", prop: "hidden", value: true }])
    expect(await agentModels(viewer, deck, model)).toBe(false)
  })

  it("are looked up once for each change to the deck, however many a viewer loads at the same time", async () => {
    const { deck, original, edited } = await sharedPhoto()
    const counted = heldQueries(stack.deck)
    const options = { deck: counted.db, originals: stack.store } as unknown as Parameters<typeof doomViewHost>[0]
    const load = () =>
      Promise.all(
        Array.from({ length: 12 }, (_, at) =>
          doomViewHost(options, viewer.email).media({ deck, sha256: at % 2 === 0 ? original : edited }),
        ),
      )
    await load()
    await load()
    expect(counted.times("doom_node")).toBe(1)
    await paint(deck, "p:1", edited)
    await load()
    expect(counted.times("doom_node")).toBe(2)
  })
})
