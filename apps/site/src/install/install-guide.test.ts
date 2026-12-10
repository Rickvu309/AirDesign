import { readFileSync } from "node:fs"
import { claudeConnectLinkOf, installLinesOf } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { installPageUrl, installStepsOf, renderLlmsTxt } from "./install-guide"

const appOrigin = readFileSync(new URL("../../.env.production", import.meta.url), "utf8").match(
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
    "Run both lines in your terminal. The second opens your browser so you can allow Claude Code. Then restart Claude Code if it is already open. For Claude Code on the web, use the Claude link above instead, then start a new session.",
  )
  expect(notes.Codex).toBe("Run this line in your terminal. Your browser opens so you can allow Codex.")
  expect(notes["Any other agent"]).toBe(
    "Add the address as a remote MCP server, then allow your agent when your browser opens.",
  )
  expect(Object.values(notes).join(" ")).not.toContain("to sign in")
})

it("adds AirDesign to Claude from one link, first on the page and in llms.txt, and sends Claude Code on the web to it", () => {
  const { steps } = installStepsOf(appOrigin ?? "")
  const link = claudeConnectLinkOf(address)
  expect(steps[0]).toEqual({
    name: "Claude",
    note: "Open this link, add the connector, then connect it and allow Claude in your browser. AirDesign then works in the Claude app and in Claude Code, on the web too.",
    lines: [],
    link: { label: "Add AirDesign to Claude", href: link },
  })
  expect(steps.filter((step) => step.link !== undefined)).toHaveLength(1)
  const text = renderLlmsTxt(appOrigin ?? "")
  expect(text.split("\n")).toContain(`[Add AirDesign to Claude](${link})`)
  expect(text.indexOf("## Claude\n")).toBeLessThan(text.indexOf("## Claude Code\n"))
  expect(text).toContain("For Claude Code on the web, use the Claude link above instead, then start a new session.")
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
