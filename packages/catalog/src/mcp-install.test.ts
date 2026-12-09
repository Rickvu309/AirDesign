import { expect, it } from "vitest"
import { installLinesOf, mcpAddressOf } from "./mcp-install.js"

const address = "https://studio.airdesign.app/mcp"

it("names the MCP address from the app origin, the way the server serves it", () => {
  expect(mcpAddressOf("https://studio.airdesign.app")).toBe(address)
})

it("gives Claude Code two lines, adding the server for every project and then signing in", () => {
  expect(installLinesOf("claude-code", address)).toEqual([
    `claude mcp add --transport http --scope user airdesign ${address}`,
    "claude mcp login airdesign",
  ])
})

it("gives Codex one line, which signs in on its own", () => {
  expect(installLinesOf("codex", address)).toEqual([`codex mcp add airdesign --url ${address}`])
})

it("gives Antigravity one line over HTTP", () => {
  expect(installLinesOf("antigravity", address)).toEqual([`agy mcp add --type http airdesign ${address}`])
})
