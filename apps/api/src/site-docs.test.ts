import { existsSync, readFileSync } from "node:fs"
import { guides } from "@airdesign/agent"
import { catalog, projectTools, toolInputSchema } from "@airdesign/catalog"
import { expect, it } from "vitest"

import { factsOf, referencePages, regenCommand } from "../../../tooling/regen/site-docs.mjs"
import { settings } from "./platform/settings-table.js"
import { routes } from "./server.js"

const root = new URL("../../../", import.meta.url)

const facts = await factsOf({
  routes,
  tools: projectTools(catalog),
  inputSchemaOf: toolInputSchema,
  guides: guides(),
  settings,
})

it(`keeps the docs pages for tools, routes and settings equal to the code (${regenCommand})`, () => {
  for (const [file, text] of referencePages(facts)) {
    const at = new URL(file, root)
    expect(existsSync(at), `${file} is missing: run ${regenCommand}`).toBe(true)
    expect(readFileSync(at, "utf8"), `${file} is stale: run ${regenCommand}`).toBe(text)
  }
})

it("marks a route that refuses a caller with no session, and only those", () => {
  const session = new Map(facts.routes.map((route) => [route.path, route.session]))
  expect(session.get("/decks/list")).toBe(true)
  expect(session.get("/doom/edit")).toBe(true)
  expect(session.get("/sign-in/email")).toBe(false)
  expect(session.get("/health")).toBe(false)
  expect(session.get("/mcp")).toBe(false)
  expect(facts.routes).toHaveLength(routes.length)
})

it("lists every tool the MCP server lists, with its title and hints", () => {
  expect(facts.tools.map((tool) => tool.name)).toEqual(projectTools(catalog).map((tool) => tool.name))
  const undo = facts.tools.find((tool) => tool.name === "airdesign_undo_run")
  expect(undo?.title).toBe(catalog.undo_run.title)
  expect(undo?.annotations.destructiveHint).toBe(true)
})
