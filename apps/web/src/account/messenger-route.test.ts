import { expect, it } from "vitest"
import { messengerRoute } from "./messenger-route"

it.each([
  ["/", "editor", true],
  ["/all", "editor", true],
  ["/aira", "editor", true],
  ["/settings/usage", "editor", true],
  ["/s/deck-1", "editor", true],
  ["/", "aira", true],
  ["/s/deck-1", "aira", false],
  ["/screens/s81-04-account-feedback-empty", "editor", false],
  ["/p/AAAAAAAAAAAAAAAAAAAAAA", "editor", false],
  ["/p/AAAAAAAAAAAAAAAAAAAAAA", "aira", false],
] as const)("starts the Messenger on %s (%s layout): %s", (path, layout, shown) => {
  expect(messengerRoute(path, layout)).toBe(shown)
})
