import { expect, it } from "vitest"
import { connectChoices, setupPromptOf, type ConnectChoice } from "@/copy/connect-agent-copy"

const choices: readonly ConnectChoice[] = connectChoices
const ways = choices.flatMap((choice) => choice.ways)

it("offers Claude, ChatGPT, Gemini and Other, in that order", () => {
  expect(choices.map((choice) => choice.name)).toEqual(["Claude", "ChatGPT", "Gemini", "Other"])
})

it("gives every coding agent a prompt and every app the address", () => {
  const kinds = Object.fromEntries(ways.map((way) => [way.tab, way.kind]))
  expect(kinds).toEqual({
    "Claude app": "address",
    "Claude Code": "prompt",
    "ChatGPT app": "address",
    Codex: "prompt",
    "Gemini app": "address",
    Antigravity: "prompt",
    Other: "address",
  })
})

it("names each way once", () => {
  expect(new Set(ways.map((way) => way.id)).size).toBe(ways.length)
})

it("opens an app's own page over https", () => {
  const links = ways.flatMap((way) => (way.kind === "address" && way.open ? [way.open.href] : []))
  expect(links).toEqual([
    "https://claude.ai/customize/connectors",
    "https://chatgpt.com/plugins",
    "https://gemini.google.com/apps",
  ])
})

it("gives each coding agent a one-shot setup prompt with its command, config fallback, browser OAuth note, and sign-in step", () => {
  const address = "https://studio.airdesign.app/mcp"

  const claudeCode = setupPromptOf("claude-code", address)
  expect(claudeCode).toContain(`claude mcp add --transport http --scope user airdesign ${address}`)
  expect(claudeCode).toContain("claude mcp remove airdesign")
  expect(claudeCode).toContain("~/.claude.json")
  expect(claudeCode).toContain("OAuth")
  expect(claudeCode).toContain("/mcp")
  expect(claudeCode).toContain("claude mcp login airdesign")

  const codex = setupPromptOf("codex", address)
  expect(codex).toContain(`codex mcp add airdesign --url ${address}`)
  expect(codex).toContain("codex mcp remove airdesign")
  expect(codex).toContain("~/.codex/config.toml")
  expect(codex).toContain("OAuth")
  expect(codex).toContain("codex mcp login airdesign")

  const antigravity = setupPromptOf("antigravity", address)
  expect(antigravity).toContain(`agy mcp add --type http airdesign ${address}`)
  expect(antigravity).toContain("~/.gemini/config/mcp_config.json")
  expect(antigravity).toContain("OAuth")
  expect(antigravity).toContain("/mcp")
})
