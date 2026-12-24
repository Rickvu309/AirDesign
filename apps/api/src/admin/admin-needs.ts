import type { AdminNeed, AdminPersonNeeds } from "@airdesign/catalog"

const day = 86_400_000

export const needWindows = {
  recent: 7 * day,
  settleIn: day,
  neverStarted: 14 * day,
  quietAfter: 14 * day,
  quietUntil: 45 * day,
  history: 60 * day,
} as const

const quietActiveDays = 3
const nearlySpent = 0.9
const resetCents = 500
const shownPeople = 20
const quotedWords = 200

export type NeedFacts = {
  readonly now: number
  readonly allowance: number
  readonly people: readonly {
    readonly email: string
    readonly name: string
    readonly signedUp: Date | null
    readonly lastActive: Date | null
    readonly madeDeck: boolean
  }[]
  readonly feedback: readonly {
    readonly email: string
    readonly at: Date
    readonly text: string
    readonly sender: "person" | "agent"
  }[]
  readonly failures: readonly { readonly email: string; readonly count: number; readonly last: Date }[]
  readonly spends: readonly { readonly email: string; readonly spent: number; readonly credits: number }[]
  readonly activeDays: ReadonlyMap<string, ReadonlySet<string>>
}

type Person = NeedFacts["people"][number]
type Ranked = { readonly need: AdminNeed; readonly at: number }
type Reason = (facts: NeedFacts, person: Person) => Ranked | undefined

export function clipped(text: string, most: number): string {
  return text.length <= most ? text : `${text.slice(0, most - 1).replace(/[\uD800-\uDBFF]$/, "")}…`
}

function age(facts: NeedFacts, at: Date): number {
  return facts.now - at.getTime()
}

const reasons: readonly Reason[] = [
  (facts, person) => {
    const sent = facts.feedback
      .filter((each) => each.email === person.email && age(facts, each.at) < needWindows.recent)
      .sort((a, b) => b.at.getTime() - a.at.getTime())
    const newest = sent[0]
    if (newest === undefined) return undefined
    const at = newest.at.toISOString()
    const words = clipped(newest.text, quotedWords)
    return { at: newest.at.getTime(), need: { kind: "feedback", at, words, from: newest.sender, count: sent.length } }
  },
  (facts, person) => {
    const failed = facts.failures.find((each) => each.email === person.email)
    if (failed === undefined || failed.count === 0) return undefined
    return {
      at: failed.last.getTime(),
      need: { kind: "aira-failed", at: failed.last.toISOString(), count: failed.count },
    }
  },
  (facts, person) => {
    const { allowance } = facts
    const spend = facts.spends.find((each) => each.email === person.email)
    if (spend === undefined || allowance === 0) return undefined
    if (spend.spent < allowance * nearlySpent || spend.credits >= resetCents) return undefined
    return {
      at: spend.spent,
      need: { kind: "allowance", spent: spend.spent, allowed: allowance, credits: spend.credits },
    }
  },
  (facts, { signedUp, madeDeck }) => {
    if (signedUp === null || madeDeck) return undefined
    const old = age(facts, signedUp)
    if (old < needWindows.settleIn || old >= needWindows.neverStarted) return undefined
    return { at: signedUp.getTime(), need: { kind: "never-started", at: signedUp.toISOString() } }
  },
  (facts, { email, lastActive }) => {
    const days = facts.activeDays.get(email)?.size ?? 0
    if (lastActive === null || days < quietActiveDays) return undefined
    const old = age(facts, lastActive)
    if (old < needWindows.quietAfter || old >= needWindows.quietUntil) return undefined
    return { at: lastActive.getTime(), need: { kind: "quiet", at: lastActive.toISOString(), days } }
  },
]

export function needsYou(facts: NeedFacts): { readonly total: number; readonly people: AdminPersonNeeds[] } {
  const found = facts.people.flatMap((person) => {
    const ranked = reasons.map((reason) => reason(facts, person))
    const rank = ranked.findIndex((each) => each !== undefined)
    const first = ranked[rank]
    if (first === undefined) return []
    const needs = ranked.flatMap((each) => (each === undefined ? [] : [each.need]))
    return [{ rank, at: first.at, person: { email: person.email, name: person.name.slice(0, 200), needs } }]
  })
  found.sort((a, b) => a.rank - b.rank || b.at - a.at || a.person.email.localeCompare(b.person.email))
  return { total: found.length, people: found.slice(0, shownPeople).map((each) => each.person) }
}
