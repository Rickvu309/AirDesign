import type { IncomingMessage, ServerResponse } from "node:http"

import { doomRoutes, readDeckId, shareRoutes, stampFormat } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { DeckScreenshots, shelfOf } from "./doom/deck-screenshots.js"
import { doomRouteList, doomViewHost } from "./doom/doom-route.js"
import { Leaving } from "./platform/leaving.js"
import type { DeckListen } from "./platform/listen.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let viewer: Person
let editor: Person
let deck = ""

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  viewer = await stack.person("viewer")
  editor = await stack.person("editor")
  deck = await stack.deckOf(owner)
  await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
  await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)
})

afterAll(async () => {
  await stack.close()
})

const sent = { keys: [], images: [] }

it("keeps screenshots only from a tab that may edit the deck", async () => {
  const keep = (who: Person) => stack.post(doomRoutes.screenshots.path, { deck, rev: 1, screenshots: sent }, who)
  expect(await keep(viewer)).toEqual(stampFormat({ ok: false, refusal: "owner" }))
  expect(await keep(editor)).toMatchObject({ ok: true, deck })
  expect(await keep(owner)).toMatchObject({ ok: true, deck })
})

function wantingScreenshots() {
  const leases: string[] = []
  const screenshots = {
    wanted: () => true,
    wantedAmong: () => [],
    keep: () => [],
    watchTab: () => undefined,
    lease: (leased: string, signal: AbortSignal) => {
      leases.push(leased)
      return new Promise<boolean>((resolve) => signal.addEventListener("abort", () => resolve(false)))
    },
  } as unknown as DeckScreenshots
  const listen = {
    ready: async () => undefined,
    wait: (signal: AbortSignal) => new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve())),
  } as unknown as DeckListen
  return {
    leases,
    options: {
      deck: stack.deck,
      listen,
      leaving: new Leaving(),
      screenshots,
      track: () => undefined,
      countClient: () => undefined,
    },
  }
}

it("asks only a tab that may edit to paint screenshots, held or not", async () => {
  for (const [who, paints] of [
    [viewer, false],
    [editor, true],
  ] as const) {
    const wanting = wantingScreenshots()
    const host = doomViewHost(wanting.options, who.email, 50)
    const caught = (await host.since({ deck, rev: 1 }, new AbortController().signal)) as Record<string, unknown>
    expect([who.email, caught.ok, caught.screenshots === true]).toEqual([who.email, true, paints])
    await host.since({ deck, rev: 1, wait: true }, new AbortController().signal)
    expect([who.email, wanting.leases.length > 0]).toEqual([who.email, paints])
  }
})

it("still counts a tab as open when its held question ends with nothing new, and not once the tab has left", async () => {
  const id = readDeckId(deck)
  if (!id.ok) throw new Error(deck)
  for (const leaves of [false, true]) {
    const screenshots = new DeckScreenshots()
    const left = new AbortController()
    const options = { ...wantingScreenshots().options, screenshots, editorHold: leaves ? 60_000 : 50 }
    const answers: unknown[] = []
    const routes = doomRouteList<{ options: typeof options; req: IncomingMessage; res: ServerResponse }>({
      signedJson: async () => undefined,
      answerSize: () => undefined,
      sendJson: () => undefined,
      gone: () => left.signal,
      jsonRoute: (served, answer) => ({
        method: "POST",
        caller: "own-page",
        path: served.path,
        serve: async (visit) => {
          const parsed = served.read({ deck, rev: 1, wait: true }) as Parameters<typeof answer>[1]
          answers.push(await answer(visit, parsed, owner.email))
        },
      }),
    })
    const since = routes.find(({ path }) => path === doomRoutes.since.path)
    const asked = since?.serve({ options, req: { headers: {} } as IncomingMessage, res: {} as ServerResponse })
    await expect.poll(() => screenshots.openTab(owner.email)?.deck).toBe(deck)
    if (leaves) left.abort()
    await asked
    expect(answers).toHaveLength(1)
    expect(screenshots.openTab(owner.email)).toBeUndefined()
    expect(screenshots.leased(shelfOf(id.deck, owner.email))).toBe(!leaves)
  }
})
