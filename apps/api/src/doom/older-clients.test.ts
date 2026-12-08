import { deckFormat } from "@airdesign/catalog"
import { expect, it } from "vitest"

import type { Signal } from "../signals/signals.js"
import { clientCounter, countedEvery } from "./older-clients.js"

function counting() {
  const seen: [string | undefined, Signal][] = []
  let now = 0
  const count = clientCounter(
    (email, signal) => void seen.push([email, signal]),
    () => now,
  )
  return { seen, count, later: (by: number) => void (now += by) }
}

const event = (format: string, surface: string) => ({ event: "deck_client", properties: { format, surface } })

it("counts a stale tab following a deck once an hour, not on every request", () => {
  const { seen, count, later } = counting()
  for (let poll = 0; poll < (24 * 60 * 60) / 25; poll += 1) {
    count("a@example.com", undefined, "app")
    later(25_000)
  }
  expect(seen).toEqual(Array.from({ length: 24 }, () => ["a@example.com", event("none", "app")]))
})

it("counts each account, surface and format on its own, and nothing for a tab on this code", () => {
  const { seen, count, later } = counting()
  count("a@example.com", String(deckFormat), "app")
  count("a@example.com", undefined, "app")
  count("a@example.com", undefined, "chat")
  count("a@example.com", String(deckFormat - 1), "app")
  count("b@example.com", undefined, "app")
  count(undefined, undefined, "guest")
  count(undefined, undefined, "guest")
  later(countedEvery - 1)
  count("a@example.com", undefined, "app")
  later(1)
  count("a@example.com", undefined, "app")
  expect(seen).toEqual([
    ["a@example.com", event("none", "app")],
    ["a@example.com", event("none", "chat")],
    ["a@example.com", event(String(deckFormat - 1), "app")],
    ["b@example.com", event("none", "app")],
    [undefined, event("none", "guest")],
    ["a@example.com", event("none", "app")],
  ])
})
