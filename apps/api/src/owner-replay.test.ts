import { sameValue } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { askForm, verifierPair } from "./testing/harness.js"
import { address, deckName, invalidToken, ownerStack, type Claim } from "./testing/owner-stack.js"
import { specGraph, type SpecState, type Value } from "./testing/spec-graph.js"

describe("only a deck's members act on it", () => {
  const stack = ownerStack()
  const {
    sign,
    register,
    approve,
    exchange,
    rotate,
    opened,
    shared,
    row,
    claimOf,
    edit,
    read,
    editRefusalOf,
    readOutcome,
  } = stack

  describe("the OnlyMembersAct spec", () => {
    type Account = "a" | "b"
    type Party = {
      readonly email: string
      readonly cookie: string
      clientId?: string
      verifier?: string
      code?: string
      readonly access: Map<number, string>
      readonly refresh: Map<number, string>
    }
    type Step =
      | { readonly action: "Register" | "Approve" | "Exchange" | "ExchangeAgain"; readonly account: Account }
      | { readonly action: "Rotate" | "ReplayRotated" | "Revoke"; readonly account: Account }
      | {
          readonly action: "CookieCall"
          readonly account: Account
          readonly deck: string
          readonly claim?: Account
          readonly tool?: "read"
        }
      | {
          readonly action: "TokenCall" | "TokenRefused"
          readonly account: Account
          readonly generation: number
          readonly deck: string
          readonly claim?: Account
          readonly tool?: "read"
        }
      | { readonly action: "RefreshAsBearer"; readonly account: Account; readonly generation: number }

    function next(state: SpecState, step: Step): SpecState {
      const suffix = step.account === "a" ? "A" : "B"
      const code = state[`code${suffix}`]
      const generation = Number(state[`generation${suffix}`])
      const grant = (values: { code: string; generation: number; revoked: boolean }) => ({
        ...state,
        [`code${suffix}`]: values.code,
        [`generation${suffix}`]: values.generation,
        [`revoked${suffix}`]: values.revoked,
      })
      const owner = (deck: string) => (deck === "deckA" ? "a" : deck === "unmade" ? "nobody" : "b")
      const role = (deck: string) => {
        if (owner(deck) === step.account) return "owner"
        if (step.account === "a" && deck === "viewB") return "can-view"
        if (step.account === "a" && deck === "editB") return "can-edit"
        return "none"
      }
      const called = (deck: string, kind: "edit" | "read") => {
        const held = role(deck)
        const outcome =
          deck === "unmade" ? "deck" : held === "none" || (kind === "edit" && held === "can-view") ? "owner" : "landed"
        const landed = outcome === "landed"
        return {
          ...state,
          callHolder: landed ? step.account : "nobody",
          callAccount: landed ? step.account : "nobody",
          callDeck: landed ? deck : "none",
          callKind: landed ? kind : "none",
          callOutcome: outcome,
        }
      }
      const refused = {
        ...state,
        callHolder: "nobody",
        callAccount: "nobody",
        callDeck: "none",
        callKind: "none",
        callOutcome: "invalid",
      }
      if (step.action === "Register") return grant({ code: "client", generation: 0, revoked: false })
      if (step.action === "Approve") return grant({ code: "open", generation: 0, revoked: false })
      if (step.action === "Exchange") return grant({ code: "used", generation: 1, revoked: false })
      if (step.action === "Rotate") return grant({ code: "used", generation: generation + 1, revoked: false })
      if (step.action === "CookieCall" || step.action === "TokenCall") return called(step.deck, step.tool ?? "edit")
      if (step.action === "TokenRefused" || step.action === "RefreshAsBearer") return refused
      if (typeof code !== "string") throw new Error("code")
      return grant({ code, generation, revoked: true })
    }

    it("replays traces of the spec through POST /mcp and the OAuth routes", async () => {
      const graph = await specGraph("owner", "Owner")
      const initial = [...graph.states.entries()].find(
        ([, state]) => state.codeA === "none" && state.codeB === "none" && state.callOutcome === "none",
      )
      if (initial === undefined) throw new Error("initial")
      const traces: readonly (readonly Step[])[] = [
        [
          { action: "CookieCall", account: "a", deck: "deckA" },
          { action: "CookieCall", account: "a", deck: "deckB" },
          { action: "CookieCall", account: "b", deck: "unmade" },
          { action: "Register", account: "a" },
          { action: "Approve", account: "a" },
          { action: "Exchange", account: "a" },
          { action: "TokenCall", account: "a", generation: 1, deck: "deckA" },
          { action: "TokenCall", account: "a", generation: 1, deck: "deckB" },
          { action: "TokenCall", account: "a", generation: 1, deck: "deckB", claim: "b" },
          { action: "CookieCall", account: "a", deck: "deckB", claim: "b", tool: "read" },
          { action: "TokenCall", account: "a", generation: 1, deck: "deckA", claim: "b", tool: "read" },
          { action: "TokenCall", account: "a", generation: 1, deck: "unmade" },
          { action: "RefreshAsBearer", account: "a", generation: 1 },
          { action: "Rotate", account: "a" },
          { action: "TokenRefused", account: "a", generation: 1, deck: "deckA" },
          { action: "TokenCall", account: "a", generation: 2, deck: "deckA" },
          { action: "Register", account: "b" },
          { action: "Approve", account: "b" },
          { action: "Exchange", account: "b" },
          { action: "TokenCall", account: "b", generation: 1, deck: "deckA" },
          { action: "TokenCall", account: "b", generation: 1, deck: "deckB" },
          { action: "CookieCall", account: "a", deck: "deckB", tool: "read" },
          { action: "TokenCall", account: "b", generation: 1, deck: "deckB", claim: "a" },
          { action: "ReplayRotated", account: "a" },
          { action: "TokenRefused", account: "a", generation: 2, deck: "deckA" },
          { action: "CookieCall", account: "a", deck: "deckA" },
          { action: "Revoke", account: "b" },
          { action: "TokenRefused", account: "b", generation: 1, deck: "deckB" },
          { action: "CookieCall", account: "b", deck: "deckB" },
        ],
        [
          { action: "CookieCall", account: "a", deck: "viewB", tool: "read" },
          { action: "CookieCall", account: "a", deck: "viewB" },
          { action: "CookieCall", account: "a", deck: "editB" },
          { action: "CookieCall", account: "a", deck: "editB", tool: "read" },
          { action: "CookieCall", account: "b", deck: "viewB" },
          { action: "CookieCall", account: "b", deck: "editB", tool: "read" },
          { action: "Register", account: "a" },
          { action: "Approve", account: "a" },
          { action: "Exchange", account: "a" },
          { action: "TokenCall", account: "a", generation: 1, deck: "viewB", tool: "read" },
          { action: "TokenCall", account: "a", generation: 1, deck: "viewB", claim: "b" },
          { action: "TokenCall", account: "a", generation: 1, deck: "editB", claim: "b" },
          { action: "Register", account: "b" },
          { action: "Approve", account: "b" },
          { action: "Exchange", account: "b" },
          { action: "TokenCall", account: "b", generation: 1, deck: "editB" },
          { action: "TokenCall", account: "b", generation: 1, deck: "deckA", tool: "read" },
          { action: "Revoke", account: "b" },
          { action: "TokenRefused", account: "b", generation: 1, deck: "editB" },
        ],
        [
          { action: "Register", account: "b" },
          { action: "Approve", account: "b" },
          { action: "Exchange", account: "b" },
          { action: "TokenCall", account: "b", generation: 1, deck: "deckA" },
          { action: "ExchangeAgain", account: "b" },
          { action: "TokenRefused", account: "b", generation: 1, deck: "deckB" },
          { action: "CookieCall", account: "b", deck: "deckA" },
        ],
      ]
      const failures: string[] = []
      for (const [index, trace] of traces.entries()) {
        const parties: Record<Account, Party> = {
          a: { email: "", cookie: "", access: new Map(), refresh: new Map() },
          b: { email: "", cookie: "", access: new Map(), refresh: new Map() },
        }
        for (const account of ["a", "b"] as const) {
          const email = address(`replay${String(index)}${account}`)
          parties[account] = { email, cookie: await sign(email), access: new Map(), refresh: new Map() }
        }
        const decks: Record<string, string> = {
          deckA: await opened(parties.a.cookie),
          deckB: await opened(parties.b.cookie),
          viewB: await shared(parties.b.cookie, parties.a.email, "can-view"),
          editB: await shared(parties.b.cookie, parties.a.email, "can-edit"),
          unmade: deckName(),
        }
        let state = initial[1]
        let id = initial[0]
        for (const step of trace) {
          const expected = next(state, step)
          const edge = graph.edges.find((item) => item.from === id && sameValue(graph.states.get(item.to), expected))
          if (edge === undefined) {
            failures.push(
              `trace ${String(index)} ${step.action} is not a step of the spec from ${JSON.stringify(state)}`,
            )
            break
          }
          const rows = await Promise.all(Object.values(decks).map((value) => row(value)))
          const outcome = await act(parties, decks, step)
          const after = await Promise.all(Object.values(decks).map((value) => row(value)))
          const where = `trace ${String(index)} ${step.action} ${JSON.stringify(step)}`
          if (outcome !== undefined && outcome !== expected.callOutcome) {
            failures.push(`${where} answered ${outcome}, the spec says ${String(expected.callOutcome)}`)
          }
          const edited = !("tool" in step && step.tool === "read")
          const landedOn = outcome === "landed" && edited && "deck" in step ? decks[step.deck] : undefined
          for (const [position, value] of Object.values(decks).entries()) {
            const was = rows[position]
            const now = after[position]
            if (value === landedOn) {
              if (now?.rev !== (was?.rev ?? -1) + 1) failures.push(`${where} did not land on ${value}`)
            } else if (!sameValue(was, now)) failures.push(`${where} changed ${value}`)
          }
          const stored = await storedState(parties, decks)
          const grants = Object.fromEntries(Object.entries(expected).filter(([key]) => !key.startsWith("call")))
          if (!sameValue(stored, grants)) {
            failures.push(`${where} stored ${JSON.stringify(stored)}, the spec says ${JSON.stringify(grants)}`)
          }
          state = expected
          id = edge.to
        }
      }
      expect(failures).toEqual([])
    }, 20_000)

    function claimFor(parties: Record<Account, Party>, step: Step): Claim {
      if (!("claim" in step) || step.claim === undefined) return {}
      const whole = claimOf(parties[step.claim].email)
      const own = [step.account === "a" ? "deckA" : "deckB", "viewB", "editB"].includes(step.deck)
      return own ? { headers: whole.headers ?? {} } : whole
    }

    async function act(
      parties: Record<Account, Party>,
      decks: Record<string, string>,
      step: Step,
    ): Promise<string | undefined> {
      const party = parties[step.account]
      if (step.action === "Register") {
        party.clientId = await register()
        return undefined
      }
      if (step.action === "Approve") {
        const { verifier, challenge } = verifierPair()
        party.verifier = verifier
        party.code = await approve(party.cookie, party.clientId ?? "", challenge)
        return undefined
      }
      if (step.action === "Exchange" || step.action === "ExchangeAgain") {
        const pair = await exchange(party.clientId ?? "", party.code ?? "", party.verifier ?? "")
        if (pair !== undefined) {
          party.access.set(1, pair.access)
          party.refresh.set(1, pair.refresh)
        }
        return undefined
      }
      if (step.action === "Rotate" || step.action === "ReplayRotated" || step.action === "Revoke") {
        const generation = Math.max(...party.refresh.keys())
        const used = step.action === "ReplayRotated" ? generation - 1 : generation
        const refresh = party.refresh.get(used) ?? ""
        if (step.action === "Revoke") {
          await askForm(stack.base(), "/oauth/revoke", { token: refresh })
          return undefined
        }
        const pair = await rotate(party.clientId ?? "", refresh)
        if (pair !== undefined) {
          party.access.set(generation + 1, pair.access)
          party.refresh.set(generation + 1, pair.refresh)
        }
        return undefined
      }
      const target = "deck" in step ? (decks[step.deck] ?? "") : (decks.deckA ?? "")
      if (step.action !== "CookieCall" && !("generation" in step)) throw new Error(step.action)
      const credential =
        step.action === "CookieCall"
          ? { cookie: party.cookie }
          : {
              bearer:
                (step.action === "RefreshAsBearer" ? party.refresh : party.access).get(step.generation) ?? "unknown",
            }
      const claimed = claimFor(parties, step)
      const reading = "tool" in step && step.tool === "read"
      const answer = reading ? await read(credential, target, claimed) : await edit(credential, target, claimed)
      if (answer.status === 401)
        return answer.challenge === invalidToken ? "invalid" : `401 ${String(answer.challenge)}`
      if (reading) return readOutcome(answer)
      if (answer.answer?.ok === true) return "landed"
      return editRefusalOf(answer)
    }

    async function storedState(
      parties: Record<Account, Party>,
      decks: Record<string, string>,
    ): Promise<Record<string, Value>> {
      const stored: Record<string, Value> = {}
      for (const account of ["a", "b"] as const) {
        const party = parties[account]
        const suffix = account === "a" ? "A" : "B"
        const result = await stack.session().query<{
          principal: string
          code: string
          generation: number
          revoked: boolean
        }>("select principal, code, generation, revoked from session.oauth_grant where client_id = $1", [party.clientId ?? ""])
        const grant = result.rows[0]
        stored[`code${suffix}`] = party.clientId === undefined ? "none" : (grant?.code ?? "client")
        stored[`generation${suffix}`] = grant?.generation ?? 0
        stored[`revoked${suffix}`] = grant?.revoked ?? false
        if (grant !== undefined && grant.principal !== party.email) stored[`principal${suffix}`] = grant.principal
      }
      const owners = await Promise.all(
        ["deckA", "deckB", "viewB", "editB"].map(async (name) => (await row(decks[name] ?? ""))?.owner),
      )
      const expected = [parties.a.email, parties.b.email, parties.b.email, parties.b.email]
      if (!sameValue(owners, expected)) stored.owners = JSON.stringify(owners)
      if ((await row(decks.unmade ?? "")) !== undefined) stored.unmade = "created"
      return stored
    }
  })
})
