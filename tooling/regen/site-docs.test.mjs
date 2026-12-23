import assert from "node:assert/strict"
import { test } from "node:test"
import { callerOf, shownSignIn } from "./site-docs.mjs"

test("the routes page prints each route's declared caller", () => {
  assert.equal(callerOf({ path: "/decks/list", caller: "own-page" }, "yes"), "our page")
  assert.equal(callerOf({ path: "/sign-in/code", caller: "own-page" }, "no"), "our page")
  assert.equal(callerOf({ path: "/mcp", caller: "agent" }, "yes"), "agent")
  assert.equal(callerOf({ path: "/files", caller: "link-or-token" }, "link or token"), "link or token")
})

test("the routes page refuses a declaration that the route's answer contradicts", () => {
  assert.throws(() => callerOf({ path: "/files", caller: "anyone" }, "link or token"), /declares caller anyone/)
  assert.throws(() => callerOf({ path: "/health", caller: "link-or-token" }, "no"), /route-caller\.rule\.md/)
  assert.throws(() => callerOf({ path: "/decks/list", caller: "anyone" }, "yes"), /declares caller anyone/)
  assert.throws(() => callerOf({ path: "/x" }, "no"), /declares caller undefined/)
})

test("the routes page says an admin route needs an admin's session, not a link or token", () => {
  assert.equal(shownSignIn({ path: "/admin/data/people", caller: "admin" }, "link or token"), "admin session")
  assert.equal(shownSignIn({ path: "/files", caller: "link-or-token" }, "link or token"), "link or token")
})
