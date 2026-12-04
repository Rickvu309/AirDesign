import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { oauth, openGrant, rotationGrace, type Command, type Grant } from "./index.js"

const principal = "ada@studio"
const now = 1_000_000
const later = now + rotationGrace

function exchanged(): Grant {
  const result = oauth(openGrant(principal), { command: "exchange", rotates: true })
  expect(result.accepted).toBe(true)
  return result.grant
}

describe("rotation grace", () => {
  it("a retried refresh whose answer was lost succeeds at the current generation", () => {
    const rotated = oauth(exchanged(), { command: "rotate", generation: 1, now })
    expect(rotated.accepted).toBe(true)
    expect(rotated.grant.generation).toBe(2)
    const retry = oauth(rotated.grant, { command: "rotate", generation: 1, now: now + 5_000 })
    expect(retry.accepted).toBe(true)
    expect(retry.grant).toBe(rotated.grant)
    expect(oauth(retry.grant, { command: "rotate", generation: 2, now: now + 6_000 }).grant.generation).toBe(3)
  })

  it("two refreshers sharing one refresh token both stay linked", () => {
    let grant = exchanged()
    for (let generation = 1; generation <= 3; generation += 1) {
      const at = now + generation * 3_600_000
      const first = oauth(grant, { command: "rotate", generation, now: at })
      const second = oauth(first.grant, { command: "rotate", generation, now: at + 200 })
      expect([first.accepted, second.accepted]).toEqual([true, true])
      expect(second.grant).toBe(first.grant)
      expect(second.grant).toMatchObject({ generation: generation + 1, revoked: false })
      grant = second.grant
    }
    expect(oauth(grant, { command: "call", generation: 4, now: now + 4 * 3_600_000 }).accepted).toBe(true)
  })

  it("the previous access token calls until the grace window ends", () => {
    const rotated = oauth(exchanged(), { command: "rotate", generation: 1, now }).grant
    expect(oauth(rotated, { command: "call", generation: 1, now: later - 1 }).accepted).toBe(true)
    expect(oauth(rotated, { command: "call", generation: 1, now: later }).accepted).toBe(false)
    expect(oauth(rotated, { command: "call", generation: 2, now: later }).accepted).toBe(true)
  })

  it("a refresh token two generations old revokes the grant inside the grace window", () => {
    const second = oauth(exchanged(), { command: "rotate", generation: 1, now }).grant
    const third = oauth(second, { command: "rotate", generation: 2, now: now + 1_000 }).grant
    const replay = oauth(third, { command: "rotate", generation: 1, now: now + 2_000 })
    expect(replay.accepted).toBe(false)
    expect(replay.grant).toMatchObject({ generation: 3, revoked: true })
    expect(oauth(replay.grant, { command: "call", generation: 3, now: now + 2_000 }).accepted).toBe(false)
  })

  it("accepts the current generation, the previous one only inside the grace window, and nothing after revocation", () => {
    const generation = fc.oneof(fc.integer({ min: -1, max: 8 }), fc.constant(1.5), fc.constant(Number.NaN))
    const step = fc.oneof(
      fc.record({ command: fc.constant("exchange" as const), rotates: fc.boolean() }),
      fc.record({ command: fc.constant("call" as const), generation }),
      fc.record({ command: fc.constant("rotate" as const), generation }),
      fc.constant({ command: "revoke" as const }),
    )
    const gap = fc.oneof(
      fc.constantFrom(0, rotationGrace - 1, rotationGrace),
      fc.integer({ min: 0, max: 2 * rotationGrace }),
    )
    fc.assert(
      fc.property(
        fc.constantFrom(principal, "agent@studio"),
        fc.array(fc.tuple(step, gap), { maxLength: 12 }),
        (who, steps) => {
          let grant = openGrant(who)
          let clock = now
          for (const [shape, wait] of steps) {
            clock += wait
            const command: Command =
              shape.command === "call" || shape.command === "rotate" ? { ...shape, now: clock } : shape
            const before = grant
            const result = oauth(grant, command)
            if (before.revoked) {
              expect(result.accepted).toBe(false)
              expect(result.grant).toBe(before)
            }
            if (!result.grant.rotates) expect(result.grant.generation).toBeLessThanOrEqual(1)
            if (!before.rotates && command.command !== "revoke") expect(result.grant.revoked).toBe(before.revoked)
            if (!result.accepted && result.grant !== before) {
              expect(before.revoked).toBe(false)
              expect(result.grant.revoked).toBe(true)
              expect(command.command).toBe("rotate")
              if (command.command === "rotate") {
                expect(Number.isInteger(command.generation)).toBe(true)
                expect(command.generation).toBeGreaterThanOrEqual(1)
                expect(command.generation).toBeLessThan(before.generation)
                const graced =
                  command.generation === before.generation - 1 && clock - (before.rotated ?? clock) < rotationGrace
                expect(graced && before.rotated !== null).toBe(false)
              }
            }
            grant = result.grant
            const callers: number[] = []
            for (let age = 0; age <= grant.generation + 1; age += 1) {
              if (oauth(grant, { command: "call", generation: age, now: clock }).accepted) callers.push(age)
            }
            const graceOpen = grant.rotated !== null && clock - grant.rotated < rotationGrace
            const allowed = graceOpen ? [grant.generation - 1, grant.generation] : [grant.generation]
            for (const age of callers) expect(allowed).toContain(age)
            if (grant.revoked) {
              expect(oauth(grant, { command: "exchange", rotates: true }).accepted).toBe(false)
              expect(oauth(grant, { command: "call", generation: grant.generation, now: clock }).accepted).toBe(false)
              expect(oauth(grant, { command: "rotate", generation: grant.generation, now: clock }).accepted).toBe(false)
              expect(oauth(grant, { command: "revoke" }).accepted).toBe(false)
            }
          }
          expect(grant.principal).toBe(who)
        },
      ),
    )
  })
})
