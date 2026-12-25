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
