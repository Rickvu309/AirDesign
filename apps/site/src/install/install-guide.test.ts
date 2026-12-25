import { readFileSync } from "node:fs"
import { installLinesOf } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { installCopy, installPageUrl, installStepsOf, renderLlmsTxt } from "./install-guide"

const appOrigin = readFileSync(new URL("../../.env.hosted", import.meta.url), "utf8").match(
  /^PUBLIC_APP_ORIGIN=(.+)$/m,
)?.[1]
const address = "https://studio.airdesign.app/mcp"

it("names the production MCP address from the site's own app origin", () => {
  expect(installStepsOf(appOrigin ?? "").address).toBe(address)
})

it("shows the lines the connect box copies, for Claude Code, Codex and Antigravity", () => {
  const lines = Object.fromEntries(installStepsOf(appOrigin ?? "").steps.map((step) => [step.name, step.lines]))
  expect(lines["Claude Code"]).toEqual(installLinesOf("claude-code", address))
  expect(lines.Codex).toEqual(installLinesOf("codex", address))
  expect(lines.Antigravity).toEqual(installLinesOf("antigravity", address))
  expect(lines["Any other agent"]).toEqual([])
})

it("says the browser opens to allow the agent, and tells a person with Claude Code open to restart it", () => {
  const notes = Object.fromEntries(installStepsOf(appOrigin ?? "").steps.map((step) => [step.name, step.note]))
  expect(notes["Claude Code"]).toBe(
    "Run both lines in your terminal. The second opens your browser so you can allow Claude Code. Then restart Claude Code if it is already open.",
  )
  expect(notes.Codex).toBe("Run this line in your terminal. Your browser opens so you can allow Codex.")
  expect(notes["Any other agent"]).toBe(
    "Add the address as a remote MCP server, then allow your agent when your browser opens.",
  )
  expect(Object.values(notes).join(" ")).not.toContain("to sign in")
})

it("writes llms.txt with the address, every line and a link to the page", () => {
  const text = renderLlmsTxt(appOrigin ?? "")
  expect(text.startsWith("# AirDesign\n\n> ")).toBe(true)
  expect(text).toContain(`MCP address: ${address}`)
  for (const agent of ["claude-code", "codex", "antigravity"] as const) {
    for (const line of installLinesOf(agent, address)) expect(text.split("\n")).toContain(line)
  }
  expect(text).toContain("no API key")
  expect(text).toContain(`](${installPageUrl})`)
  expect(installPageUrl).toBe("https://airdesign.app/mcp/")
})

it("says what an agent can do, three things to ask and what to try when it does not work, on the page and in llms.txt", () => {
  const text = renderLlmsTxt(appOrigin ?? "").split("\n")
  expect(installCopy.asks).toHaveLength(3)
  for (const ask of installCopy.asks) expect(text).toContain(`- ${ask}`)
  for (const line of installCopy.help) expect(text).toContain(`- ${line}`)
  expect(text).toContain(installCopy.use)
  expect(text.indexOf(`## ${installCopy.helpHeading}`)).toBeLessThan(text.indexOf("## Docs"))
})

it("tells an agent in llms.txt that it can make a page with Air Page, and shows one to ask for", () => {
  const text = renderLlmsTxt(appOrigin ?? "")
  expect(text).toContain("Make a deck with Air Deck or a page with Air Page.")
  expect(installCopy.use).toMatch(/makes a deck or a page/)
  expect(installCopy.asks.filter((ask) => /poster/i.test(ask) && ask.startsWith("Make "))).toHaveLength(1)
  expect(installCopy.asks.filter((ask) => ask.startsWith("Undo "))).toHaveLength(1)
})
