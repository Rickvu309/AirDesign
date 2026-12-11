import { countryHeader, forwardSecretHeader, frontRoute, visitorAddressHeader } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool } from "./index.js"

const frontSecret = "forward-secret-front-route-12345"
const visitor = { [countryHeader]: "US", [visitorAddressHeader]: "198.51.100.7" }

describe(`GET ${frontRoute.path}`, () => {
  let fronted = ""
  let bare = ""
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "front-route")
    const deck = openPool(info.deck, "front-route-deck")
    const listen = new DeckListen(info.listen)
    const shared = {
      session,
      deck,
      listen,
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      send: async () => {},
    }
    const behindFront = await serve({ ...shared, forwardSecret: frontSecret })
    const alone = await serve(shared)
    fronted = behindFront.base
    bare = alone.base
    close = async () => {
      await behindFront.close()
      await alone.close()
      await listen.close()
      await session.end()
      await deck.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  it("says only whether the request came through a front holding the API's FORWARD_SECRET", async () => {
    const trusted = await ask(fronted, "GET", frontRoute.path, undefined, undefined, {
      ...visitor,
      [forwardSecretHeader]: frontSecret,
    })
    expect(trusted.status).toBe(200)
    expect(trusted.json).toEqual({ frontVouched: true })
    const wrong = await ask(fronted, "GET", frontRoute.path, undefined, undefined, {
      ...visitor,
      [forwardSecretHeader]: "forward-secret-wrong-value",
    })
    expect(wrong.json).toEqual({ frontVouched: false })
    expect((await ask(fronted, "GET", frontRoute.path, undefined, undefined, visitor)).json).toEqual({
      frontVouched: false,
    })
  })

  it("answers false on an API with no FORWARD_SECRET, whatever the caller sends", async () => {
    const reply = await ask(bare, "GET", frontRoute.path, undefined, undefined, {
      ...visitor,
      [forwardSecretHeader]: frontSecret,
    })
    expect(reply.status).toBe(200)
    expect(reply.json).toEqual({ frontVouched: false })
  })
})
