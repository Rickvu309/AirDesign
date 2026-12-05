import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { oauth, openGrant, rotationGrace, type Command, type Grant } from "./index.js"

const principal = "ada@studio"
const now = 1_000_000
const later = now + rotationGrace

function exchanged(who = principal, rotates = true): Grant {
  const open = openGrant(who)
  const result = oauth(open, { command: "exchange", rotates })
  expect(result.accepted).toBe(true)
  expect(result.grant.code).toBe("used")
  expect(result.grant.generation).toBe(1)
  expect(result.grant.principal).toBe(who)
  expect(result.grant.rotates).toBe(rotates)
  return result.grant
}

describe("oauth", () => {
  it("a code works once", () => {
    const open = openGrant(principal)
    const first = oauth(open, { command: "exchange", rotates: true })
    expect(first.accepted).toBe(true)
    expect(first.grant.code).toBe("used")
    expect(first.grant.generation).toBe(1)
    const second = oauth(first.grant, { command: "exchange", rotates: true })
    expect(second.accepted).toBe(false)
    expect(second.grant).toBe(first.grant)
  })

  it("a rotated refresh token never works again once the grace window ends", () => {
    const current = oauth(exchanged(), { command: "rotate", generation: 1, now })
    expect(current.accepted).toBe(true)
    expect(current.grant.generation).toBe(2)
    expect(current.grant.rotated).toBe(now)
    const call = oauth(current.grant, { command: "call", generation: 1, now: later })
    expect(call.accepted).toBe(false)
    expect(call.grant).toBe(current.grant)
    const again = oauth(current.grant, { command: "rotate", generation: 1, now: later })
    expect(again.accepted).toBe(false)
    expect(again.grant.generation).toBe(2)
    expect(again.grant.revoked).toBe(true)
  })

  it("reuse of the previous refresh token after the grace window revokes the family", () => {
    const current = oauth(exchanged(), { command: "rotate", generation: 1, now })
    expect(current.accepted).toBe(true)
    const reused = oauth(current.grant, { command: "rotate", generation: 1, now: later })
    expect(reused.accepted).toBe(false)
    expect(reused.grant).not.toBe(current.grant)
    expect(reused.grant.revoked).toBe(true)
    expect(reused.grant.principal).toBe(principal)
    expect(reused.grant.generation).toBe(2)
    const call = oauth(reused.grant, { command: "call", generation: 2, now: later })
    expect(call.accepted).toBe(false)
    expect(call.grant).toBe(reused.grant)
  })

  it("after revocation no call and no rotation is accepted", () => {
    const live = exchanged()
    const revoked = oauth(live, { command: "revoke" })
    expect(revoked.accepted).toBe(true)
    expect(revoked.grant.revoked).toBe(true)
    const call = oauth(revoked.grant, { command: "call", generation: 1, now })
    expect(call.accepted).toBe(false)
    expect(call.grant).toBe(revoked.grant)
    const rotate = oauth(revoked.grant, { command: "rotate", generation: 1, now })
    expect(rotate.accepted).toBe(false)
    expect(rotate.grant).toBe(revoked.grant)
    const again = oauth(revoked.grant, { command: "revoke" })
    expect(again.accepted).toBe(false)
    expect(again.grant).toBe(revoked.grant)
  })

  it("the identity is the stored one", () => {
    const grant = exchanged("agent@studio")
    const call = oauth(grant, { command: "call", generation: 1, now })
    expect(call.accepted).toBe(true)
    expect(call.grant).toBe(grant)
    expect(call.grant.principal).toBe("agent@studio")
    const person = exchanged(principal)
    expect(person.principal).toBe(principal)
    expect(person.principal).not.toBe(grant.principal)
  })

  it("a grant that keeps its refresh token refreshes at generation 1 again and again, and never revokes", () => {
    const kept = exchanged(principal, false)
    for (let refresh = 0; refresh < 5; refresh += 1) {
      const result = oauth(kept, { command: "rotate", generation: 1, now })
      expect(result.accepted).toBe(true)
      expect(result.grant).toBe(kept)
      expect(result.grant).toEqual({
        principal,
        code: "used",
        generation: 1,
        revoked: false,
        rotates: false,
        rotated: null,
      })
    }
    expect(oauth(kept, { command: "call", generation: 1, now }).accepted).toBe(true)
    expect(oauth(kept, { command: "rotate", generation: 2, now }).grant).toBe(kept)
    expect(oauth(kept, { command: "rotate", generation: 0, now }).grant).toBe(kept)
  })

  it("revoke still ends a grant that keeps its refresh token", () => {
    const revoked = oauth(exchanged(principal, false), { command: "revoke" })
    expect(revoked.accepted).toBe(true)
    expect(revoked.grant.revoked).toBe(true)
    expect(oauth(revoked.grant, { command: "rotate", generation: 1, now }).accepted).toBe(false)
    expect(oauth(revoked.grant, { command: "call", generation: 1, now }).accepted).toBe(false)
  })

  it("whether a grant rotates is set once, by the exchange that uses its code", () => {
    expect(openGrant(principal).rotates).toBe(true)
    const kept = exchanged(principal, false)
    const again = oauth(kept, { command: "exchange", rotates: true })
    expect(again.accepted).toBe(false)
    expect(again.grant).toBe(kept)
    for (const rotates of [undefined, "false", 0, null]) {
      const open = openGrant(principal)
      const result = oauth(open, { command: "exchange", rotates } as unknown as Command)
      expect(result.accepted).toBe(false)
      expect(result.grant).toBe(open)
    }
  })

  it("rotates five times in a row and only the newest generation calls after the grace window", () => {
    let grant = exchanged()
    for (let generation = 1; generation <= 5; generation += 1) {
      const rotated = oauth(grant, { command: "rotate", generation, now })
      expect(rotated.accepted).toBe(true)
      expect(rotated.grant.generation).toBe(generation + 1)
      grant = rotated.grant
    }
    expect(grant.generation).toBe(6)
    for (let generation = 1; generation <= 5; generation += 1) {
      const call = oauth(grant, { command: "call", generation, now: later })
      expect(call.accepted).toBe(false)
      expect(call.grant).toBe(grant)
    }
    const newest = oauth(grant, { command: "call", generation: 6, now })
    expect(newest.accepted).toBe(true)
    expect(newest.grant).toBe(grant)
    expect(newest.grant.principal).toBe(principal)
  })

  it("a rotate with a generation above the current changes nothing", () => {
    const grant = exchanged()
    const above = oauth(grant, { command: "rotate", generation: 2, now })
    expect(above.accepted).toBe(false)
    expect(above.grant).toBe(grant)
    const zero = oauth(grant, { command: "rotate", generation: 0, now })
    expect(zero.accepted).toBe(false)
    expect(zero.grant).toBe(grant)
  })

  it("a non-integer generation is refused", () => {
    const grant = exchanged()
    for (const generation of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = oauth(grant, { command: "rotate", generation, now })
      expect(result.accepted).toBe(false)
      expect(result.grant).toBe(grant)
    }
  })

  it("a fresh grant accepts no call and no rotation", () => {
    const grant = openGrant(principal)
    expect(grant.principal).toBe(principal)
    expect(grant.code).toBe("open")
    expect(grant.generation).toBe(0)
    expect(grant.revoked).toBe(false)
    for (const generation of [0, 1]) {
      const call = oauth(grant, { command: "call", generation, now })
      expect(call.accepted).toBe(false)
      expect(call.grant).toBe(grant)
      const rotate = oauth(grant, { command: "rotate", generation, now })
      expect(rotate.accepted).toBe(false)
      expect(rotate.grant).toBe(grant)
      expect(rotate.grant.revoked).toBe(false)
    }
  })

  it("a rotate with 1.5 at generation 2 is refused and does not revoke", () => {
    const rotated = oauth(exchanged(), { command: "rotate", generation: 1, now })
    expect(rotated.accepted).toBe(true)
    expect(rotated.grant.generation).toBe(2)
    const fraction = oauth(rotated.grant, { command: "rotate", generation: 1.5, now })
    expect(fraction.accepted).toBe(false)
    expect(fraction.grant).toBe(rotated.grant)
    expect(fraction.grant.revoked).toBe(false)
    expect(fraction.grant.generation).toBe(2)
  })

  it("a call with a non-integer generation is refused", () => {
    const rotated = oauth(exchanged(), { command: "rotate", generation: 1, now })
    expect(rotated.grant.generation).toBe(2)
    for (const generation of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const call = oauth(rotated.grant, { command: "call", generation, now })
      expect(call.accepted).toBe(false)
      expect(call.grant).toBe(rotated.grant)
      expect(call.grant.revoked).toBe(false)
    }
  })

  it("an unknown command is refused and does not revoke", () => {
    const grant = exchanged()
    const unknown = oauth(grant, { command: "refresh" } as unknown as Command)
    expect(unknown.accepted).toBe(false)
    expect(unknown.grant).toBe(grant)
    expect(unknown.grant.revoked).toBe(false)
    const missing = oauth(grant, {} as unknown as Command)
    expect(missing.accepted).toBe(false)
    expect(missing.grant).toBe(grant)
    expect(missing.grant.revoked).toBe(false)
    const word = oauth(grant, "revoke" as unknown as Command)
    expect(word.accepted).toBe(false)
    expect(word.grant).toBe(grant)
    expect(word.grant.revoked).toBe(false)
    expect(word.grant.code).toBe("used")
  })

  it("a null command is refused and does not throw", () => {
    const grant = exchanged()
    const result = oauth(grant, null as unknown as Command)
    expect(result.accepted).toBe(false)
    expect(result.grant).toBe(grant)
    expect(result.grant.revoked).toBe(false)
  })

  it("a command that is not an object is refused and does not throw", () => {
    const grant = exchanged()
    for (const word of [undefined, "revoke", 7, true]) {
      const result = oauth(grant, word as unknown as Command)
      expect(result.accepted).toBe(false)
      expect(result.grant).toBe(grant)
    }
  })

  it("an extra principal key is ignored", () => {
    const grant = exchanged()
    const plain = { command: "call" as const, generation: 1, now }
    const extra = { ...plain, principal: "intruder", actor: "intruder" }
    const clean = oauth(grant, plain)
    const dirty = oauth(grant, extra)
    expect(clean.accepted).toBe(true)
    expect(dirty.accepted).toBe(true)
    expect(dirty.grant).toBe(grant)
    expect(dirty.grant.principal).toBe(principal)
    expect(dirty.grant).toEqual(clean.grant)
  })

  it("no command can write an extra key into the grant", () => {
    const extras = { principal: "intruder", actor: "intruder", deck: "258.8", revoked: true, code: "open" }
    const cases: readonly (readonly [Grant, Command])[] = [
      [openGrant(principal), { command: "exchange", rotates: true }],
      [exchanged(), { command: "call", generation: 1, now }],
      [exchanged(), { command: "rotate", generation: 1, now }],
      [exchanged(), { command: "revoke" }],
    ]
    for (const [grant, command] of cases) {
      const clean = oauth(grant, command)
      const dirty = oauth(grant, { ...command, ...extras } as Command)
      expect(clean.accepted).toBe(true)
      expect(dirty).toEqual(clean)
      expect(dirty.grant.principal).toBe(principal)
      expect(Object.keys(dirty.grant).sort()).toEqual([
        "code",
        "generation",
        "principal",
        "revoked",
        "rotated",
        "rotates",
      ])
    }
  })

  it("a call with a generation that is not a number is refused", () => {
    const grant = exchanged()
    for (const generation of ["1", true, [1], null, undefined, { valueOf: () => 1 }]) {
      const result = oauth(grant, { command: "call", generation, now } as unknown as Command)
      expect(result.accepted).toBe(false)
      expect(result.grant).toBe(grant)
    }
  })

  it("an extra key never changes an answer", () => {
    const text = fc.oneof(fc.constant("intruder"), fc.string({ maxLength: 4 }))
    const extra = fc.record(
      {
        principal: text,
        actor: text,
        deck: text,
        owner: text,
        code: fc.constantFrom("open", "used"),
        generation: fc.integer({ min: 0, max: 9 }),
        revoked: fc.boolean(),
        rotates: fc.boolean(),
      },
      { requiredKeys: [] },
    )
    const unknown = fc.dictionary(fc.string({ minLength: 1, maxLength: 6 }), fc.jsonValue({ maxDepth: 1 }), {
      maxKeys: 3,
    })
    const generation = fc.integer({ min: 0, max: 3 })
    const command: fc.Arbitrary<Command> = fc.oneof(
      { weight: 1, arbitrary: fc.boolean().map<Command>((rotates) => ({ command: "exchange", rotates })) },
      { weight: 2, arbitrary: generation.map<Command>((value) => ({ command: "call", generation: value, now })) },
      { weight: 5, arbitrary: generation.map<Command>((value) => ({ command: "rotate", generation: value, now })) },
      { weight: 1, arbitrary: fc.constant<Command>({ command: "revoke" }) },
    )
    fc.assert(
      fc.property(fc.boolean(), fc.array(fc.tuple(command, extra, unknown), { maxLength: 10 }), (fresh, steps) => {
        let grant = fresh ? openGrant(principal) : exchanged(principal, steps.length % 2 === 0)
        for (const [plain, keys, words] of steps) {
          const clean = oauth(grant, plain)
          const dirty = oauth(grant, { ...words, ...keys, ...plain } as Command)
          expect(dirty).toEqual(clean)
          expect(dirty.grant.principal).toBe(principal)
          expect(Object.keys(dirty.grant).sort()).toEqual([
            "code",
            "generation",
            "principal",
            "revoked",
            "rotated",
            "rotates",
          ])
          if (clean.grant === grant) {
            expect(dirty.grant).toBe(grant)
          }
          grant = clean.grant
        }
      }),
    )
  })

  it("answers any value as a command without throwing, and refuses one that is not an object", () => {
    const grant = fc.oneof(
      fc.constant(openGrant(principal)),
      fc.boolean().map((rotates) => exchanged(principal, rotates)),
    )
    fc.assert(
      fc.property(grant, fc.anything(), (held, value) => {
        const result = oauth(held, value as Command)
        expect(result.grant.principal).toBe(principal)
        if (typeof value !== "object" || value === null) {
          expect(result).toEqual({ grant: held, accepted: false })
        }
      }),
    )
  })

  it("a rotate with a generation that is not a number is refused and does not revoke", () => {
    const first = exchanged()
    const second = oauth(first, { command: "rotate", generation: 1, now }).grant
    expect(second.generation).toBe(2)
    for (const grant of [first, second]) {
      for (const generation of ["1", true, [1], null, undefined, { valueOf: () => 1 }]) {
        const result = oauth(grant, { command: "rotate", generation, now } as unknown as Command)
        expect(result.accepted).toBe(false)
        expect(result.grant).toBe(grant)
        expect(result.grant.revoked).toBe(false)
      }
    }
  })

  it("the stored principal stays exact", () => {
    for (const who of ["Alice", " ALICE ", "Ada@Studio", "", "Ñandú 258.7"]) {
      const opened = openGrant(who)
      expect(opened.principal).toBe(who)
      const first = oauth(opened, { command: "exchange", rotates: true })
      expect(first.grant.principal).toBe(who)
      const called = oauth(first.grant, { command: "call", generation: 1, now })
      expect(called.accepted).toBe(true)
      expect(called.grant.principal).toBe(who)
      const second = oauth(first.grant, { command: "rotate", generation: 1, now })
      expect(second.grant.principal).toBe(who)
      const reused = oauth(second.grant, { command: "rotate", generation: 1, now: later })
      expect(reused.grant.revoked).toBe(true)
      expect(reused.grant.principal).toBe(who)
      const revoked = oauth(first.grant, { command: "revoke" })
      expect(revoked.grant.principal).toBe(who)
    }
  })

  it("a command name must match exactly", () => {
    const opened = openGrant(principal)
    const live = exchanged()
    const named: readonly (readonly [Grant, string, object])[] = [
      [opened, "exchange", { rotates: true }],
      [live, "call", { generation: 1 }],
      [live, "rotate", { generation: 1 }],
      [live, "revoke", {}],
    ]
    for (const [grant, name, fields] of named) {
      const capital = `${name.charAt(0).toUpperCase()}${name.slice(1)}`
      for (const word of [[name], name.toUpperCase(), capital, ` ${name}`, `${name} `]) {
        const result = oauth(grant, { command: word, ...fields } as unknown as Command)
        expect(result.accepted).toBe(false)
        expect(result.grant).toBe(grant)
      }
    }
  })

  it("an extra deck key is ignored", () => {
    const grant = exchanged()
    const plain = { command: "call" as const, generation: 1, now }
    const extra = { ...plain, deck: "258.8" }
    const clean = oauth(grant, plain)
    const dirty = oauth(grant, extra)
    expect(clean.accepted).toBe(true)
    expect(dirty.accepted).toBe(true)
    expect(dirty.grant).toBe(grant)
    expect(dirty.grant).toEqual(clean.grant)
    const named = { command: "exchange" as const, rotates: true, deck: "258.8" }
    const exchange = oauth(openGrant(principal), named)
    expect(exchange.accepted).toBe(true)
    expect(exchange.grant.generation).toBe(1)
  })
})
