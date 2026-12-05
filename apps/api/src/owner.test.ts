import { describe, expect, it } from "vitest"

import { askForm, verifierPair } from "./testing/harness.js"
import { address, claimFields, deckName, invalidToken, ownerStack, type Claim } from "./testing/owner-stack.js"

describe("only a deck's owner acts on it", () => {
  const stack = ownerStack()
  const {
    sign,
    register,
    approve,
    exchange,
    rotate,
    connection,
    opened,
    row,
    claimOf,
    edit,
    read,
    editRefusalOf,
    landedRev,
    readOutcome,
  } = stack

  describe("a credential of one account on another account's deck", () => {
    it("refuses an access token of A on B's deck with owner for an edit and a read", async () => {
      const a = await connection(address("tokena"))
      const b = await sign(address("tokenb"))
      const id = await opened(b)
      const before = await row(id)
      expect(editRefusalOf(await edit({ bearer: a.pair.access }, id))).toBe("owner")
      expect(editRefusalOf(await read({ bearer: a.pair.access }, id))).toBe("owner")
      expect(await row(id)).toEqual(before)
    })

    it("refuses a session cookie of A on B's deck with owner for an edit and a read", async () => {
      const a = await sign(address("cookiea"))
      const b = await sign(address("cookieb"))
      const id = await opened(b)
      const before = await row(id)
      expect(editRefusalOf(await edit({ cookie: a }, id))).toBe("owner")
      expect(editRefusalOf(await read({ cookie: a }, id))).toBe("owner")
      expect(await row(id)).toEqual(before)
    })

    it("lands an access token of A on A's own deck", async () => {
      const a = await connection(address("ownera"))
      const id = await opened(a.cookie)
      expect(landedRev(await edit({ bearer: a.pair.access }, id))).toBe(2)
      expect(readOutcome(await read({ bearer: a.pair.access }, id))).toBe("landed")
      expect((await row(id))?.rev).toBe(2)
    })

    it("refuses a deck that does not exist yet with deck and creates nothing", async () => {
      const a = await connection(address("unmade"))
      const id = deckName()
      expect(editRefusalOf(await edit({ bearer: a.pair.access }, id))).toBe("deck")
      expect(editRefusalOf(await read({ bearer: a.pair.access }, id))).toBe("deck")
      expect(editRefusalOf(await edit({ cookie: a.cookie }, id))).toBe("deck")
      expect(await row(id)).toBeUndefined()
    })
  })

  describe("an account the caller claims", () => {
    it("acts as the account behind A's token, not one claimed in a header or an argument, on B's deck", async () => {
      const a = await connection(address("claima"))
      const bEmail = address("claimb")
      const b = await sign(bEmail)
      const id = await opened(b)
      const before = await row(id)
      const whole = claimOf(bEmail)
      const claims: Claim[] = [
        { headers: whole.headers ?? {} },
        ...claimFields.map((field) => ({ args: { [field]: bEmail } })),
        whole,
      ]
      for (const claim of claims) {
        expect(editRefusalOf(await edit({ bearer: a.pair.access }, id, claim))).toBe("owner")
        expect(editRefusalOf(await read({ bearer: a.pair.access }, id, claim))).toBe("owner")
        expect(editRefusalOf(await edit({ cookie: a.cookie }, id, claim))).toBe("owner")
      }
      expect(await row(id)).toEqual(before)
    })
  })

  describe("the bearer scheme", () => {
    it("accepts bearer and BEARER as the scheme", async () => {
      const a = await connection(address("scheme"))
      const own = await opened(a.cookie)
      const other = await opened(await sign(address("schemeb")))
      const before = await row(other)
      expect(landedRev(await edit({ bearer: a.pair.access, scheme: "bearer" }, own))).toBe(2)
      expect(landedRev(await edit({ bearer: a.pair.access, scheme: "BEARER" }, own))).toBe(3)
      expect(editRefusalOf(await edit({ bearer: a.pair.access, scheme: "BEARER" }, other))).toBe("owner")
      expect(await row(other)).toEqual(before)
    })
  })

  describe("a bearer that is not live", () => {
    it("answers 401 invalid_token and runs no tool for a revoked, rotated-out, refresh or unknown token", async () => {
      const email = address("dead")
      const cookie = await sign(email)
      const id = await opened(cookie)
      const clientId = await register()
      const { verifier, challenge } = verifierPair()
      const first = await exchange(clientId, await approve(cookie, clientId, challenge), verifier)
      if (first === undefined) throw new Error("exchange")
      const second = await rotate(clientId, first.refresh)
      if (second === undefined) throw new Error("rotate")
      const before = await row(id)
      const revokedPair = await connection(email)
      expect((await askForm(stack.base(), "/oauth/revoke", { token: revokedPair.pair.refresh })).status).toBe(200)
      for (const bearer of [first.access, second.refresh, revokedPair.pair.access, "unknown", ""]) {
        for (const answer of [await edit({ bearer }, id), await read({ bearer }, id)]) {
          expect({ status: answer.status, challenge: answer.challenge }).toEqual({
            status: 401,
            challenge: invalidToken,
          })
        }
      }
      expect(await row(id)).toEqual(before)
      expect(landedRev(await edit({ bearer: second.access }, id))).toBe(2)
    })

    it("never falls back to the cookie when a bearer is sent", async () => {
      const cookie = await sign(address("fallback"))
      const id = await opened(cookie)
      const response = await fetch(`${stack.base()}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          cookie,
          authorization: "Bearer unknown",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "airdesign_execute", arguments: { deck: id } },
        }),
      })
      expect(response.status).toBe(401)
      expect(response.headers.get("www-authenticate")).toBe(invalidToken)
    })
  })

  describe("a dead bearer beside the owner's own cookie", () => {
    it("answers 401 invalid_token for a revoked, rotated-out, expired or refresh token with B's cookie", async () => {
      const email = address("deadwithcookie")
      const cookie = await sign(email)
      const id = await opened(cookie)
      const clientId = await register()
      const { verifier, challenge } = verifierPair()
      const first = await exchange(clientId, await approve(cookie, clientId, challenge), verifier)
      if (first === undefined) throw new Error("exchange")
      const second = await rotate(clientId, first.refresh)
      if (second === undefined) throw new Error("rotate")
      const revoked = await connection(email)
      expect((await askForm(stack.base(), "/oauth/revoke", { token: revoked.pair.refresh })).status).toBe(200)
      const before = await row(id)
      const beside = { headers: { cookie } }
      const refused = async (bearer: string) => {
        for (const answer of [await edit({ bearer }, id, beside), await read({ bearer }, id, beside)]) {
          expect({ status: answer.status, challenge: answer.challenge }).toEqual({
            status: 401,
            challenge: invalidToken,
          })
        }
      }
      await refused(revoked.pair.access)
      await refused(first.access)
      await refused(second.refresh)
      stack.tick(3_600_000)
      await refused(second.access)
      expect(await row(id)).toEqual(before)
      expect(landedRev(await edit({ cookie }, id))).toBe(2)
    })
  })
})
