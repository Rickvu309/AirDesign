import { describe, expect, it } from "vitest"

import { clipped, needsYou, type NeedFacts } from "./admin-needs.js"

const now = Date.UTC(2026, 10, 11, 12)
const day = 86_400_000
const ago = (days: number, more = 0) => new Date(now - days * day - more)

function person(email: string, over: Partial<NeedFacts["people"][number]> = {}): NeedFacts["people"][number] {
  return { email, name: email, signedUp: null, lastActive: null, madeDeck: true, ...over }
}

function facts(over: Partial<NeedFacts>): NeedFacts {
  return {
    now,
    allowance: 1000,
    people: [person("bo@example.com")],
    feedback: [],
    failures: [],
    spends: [],
    activeDays: new Map(),
    ...over,
  }
}

const kinds = (over: Partial<NeedFacts>) =>
  needsYou(facts(over)).people.flatMap((each) => each.needs.map((need) => need.kind))
const activeOn = (days: number) =>
  new Map([["bo@example.com", new Set(Array.from({ length: days }, (_, at) => `2026-10-0${at + 1}`))]])
const said = (at: Date, text = "The chart is wrong") => ({
  email: "bo@example.com",
  at,
  text,
  sender: "person" as const,
})

describe("who needs you", () => {
  it("lists nobody when nothing is wrong", () => {
    expect(needsYou(facts({}))).toEqual({ total: 0, people: [] })
  })

  it.each([
    [ago(7, -1), ["feedback"]],
    [ago(7), []],
  ])("lists feedback sent less than 7 days ago (%s)", (at, expected) => {
    expect(kinds({ feedback: [said(at)] })).toEqual(expected)
  })

  it("shows the newest feedback and counts the rest of the week", () => {
    const feedback = [said(ago(3), "older"), said(ago(1), "newest"), said(ago(9), "last week")]
    expect(needsYou(facts({ feedback })).people[0]?.needs).toEqual([
      { kind: "feedback", at: ago(1).toISOString(), words: "newest", from: "person", count: 2 },
    ])
  })

  it("lists turns Aira failed with how many and the latest", () => {
    const failures = [{ email: "bo@example.com", count: 3, last: ago(2) }]
    expect(needsYou(facts({ failures })).people[0]?.needs).toEqual([
      { kind: "aira-failed", at: ago(2).toISOString(), count: 3 },
    ])
  })

  it.each([
    [900, 499, 1000, ["allowance"]],
    [899, 0, 1000, []],
    [1000, 500, 1000, []],
    [1000, 0, 0, []],
  ])("weighs %i spent and %i cents against an allowance of %i", (spent, credits, allowance, expected) => {
    expect(kinds({ allowance, spends: [{ email: "bo@example.com", spent, credits }] })).toEqual(expected)
  })

  it.each([
    [ago(1), false, ["never-started"]],
    [ago(1, -1), false, []],
    [ago(14, -1), false, ["never-started"]],
    [ago(14), false, []],
    [ago(5), true, []],
    [null, false, []],
  ])("lists a sign-up at %s with a deck made: %s as %j", (signedUp, madeDeck, expected) => {
    expect(kinds({ people: [person("bo@example.com", { signedUp, madeDeck })] })).toEqual(expected)
  })

  it.each([
    [ago(14), 3, ["quiet"]],
    [ago(14, -1), 3, []],
    [ago(45, -1), 3, ["quiet"]],
    [ago(45), 3, []],
    [ago(20), 2, []],
  ])("lists someone last active at %s after %i active days as %j", (lastActive, days, expected) => {
    expect(kinds({ people: [person("bo@example.com", { lastActive })], activeDays: activeOn(days) })).toEqual(expected)
  })

  it("orders people by their most urgent reason, then newest first, with every reason in one row", () => {
    const failed = (email: string, last: Date) => ({ email, count: 1, last })
    const answer = needsYou(
      facts({
        people: [
          person("new@example.com", { signedUp: ago(2), madeDeck: false }),
          person("old-fail@example.com"),
          person("new-fail@example.com"),
          person("bo@example.com", { signedUp: ago(3), madeDeck: false }),
        ],
        feedback: [said(ago(6))],
        failures: [failed("old-fail@example.com", ago(5)), failed("new-fail@example.com", ago(1))],
      }),
    )
    expect(answer.people.map((each) => [each.email, each.needs.map((need) => need.kind)])).toEqual([
      ["bo@example.com", ["feedback", "never-started"]],
      ["new-fail@example.com", ["aira-failed"]],
      ["old-fail@example.com", ["aira-failed"]],
      ["new@example.com", ["never-started"]],
    ])
  })

  it("sends 20 people at most and still counts everyone", () => {
    const people = Array.from({ length: 21 }, (_, at) =>
      person(`p${at}@example.com`, { signedUp: ago(2), madeDeck: false }),
    )
    const answer = needsYou(facts({ people }))
    expect(answer.total).toBe(21)
    expect(answer.people).toHaveLength(20)
  })
})

describe("clipped", () => {
  it("keeps text that fits and never splits a character in two", () => {
    expect(clipped("abc", 3)).toBe("abc")
    expect(clipped("abcd", 3)).toBe("ab…")
    expect(clipped("a😀cd", 3)).toBe("a…")
  })
})
