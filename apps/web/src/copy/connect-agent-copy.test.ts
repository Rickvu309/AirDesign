import { installLinesOf } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { connectChoices, type ConnectChoice } from "@/copy/connect-agent-copy"
import { commandOf, setupPromptOf } from "@/copy/connect-agent-lines"

const choices: readonly ConnectChoice[] = connectChoices
const ways = choices.flatMap((choice) => choice.ways)

it("offers Claude, ChatGPT, Gemini and Other, in that order", () => {
  expect(choices.map((choice) => choice.name)).toEqual(["Claude", "ChatGPT", "Gemini", "Other"])
})

it("gives Claude Code and Codex a terminal command, Antigravity a prompt and every app the address", () => {
  const kinds = Object.fromEntries(ways.map((way) => [way.tab, way.kind]))
  expect(kinds).toEqual({
    "Claude app": "address",
    "Claude Code": "command",
    "ChatGPT app": "address",
    Codex: "command",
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

const address = "https://studio.airdesign.app/mcp"

it("gives Claude Code two terminal lines, adding the server for every project and then signing in", () => {
  expect(commandOf("claude-code", address)).toBe(
    `claude mcp add --transport http --scope user airdesign ${address}\nclaude mcp login airdesign`,
  )
})

it("gives Codex one terminal line, which signs in on its own", () => {
  expect(commandOf("codex", address)).toBe(`codex mcp add airdesign --url ${address}`)
})

it("tells a person with Claude Code already open to restart it to use AirDesign", () => {
  const claudeCode = ways.find((way) => way.id === "claude-code")
  expect(claudeCode?.kind === "command" ? claudeCode.allow : "").toContain("restart it to use AirDesign")
})

it("copies the same lines the install page and llms.txt show", () => {
  expect(commandOf("claude-code", address)).toBe(installLinesOf("claude-code", address).join("\n"))
  expect(commandOf("codex", address)).toBe(installLinesOf("codex", address).join("\n"))
  expect(setupPromptOf(address)).toContain(installLinesOf("antigravity", address)[0])
})

it("gives Antigravity a one-shot setup prompt with its command, config fallback, browser OAuth note and sign-in step", () => {
  const antigravity = setupPromptOf(address)
  expect(antigravity).toContain(`agy mcp add --type http airdesign ${address}`)
  expect(antigravity).toContain("~/.gemini/config/mcp_config.json")
  expect(antigravity).toContain("OAuth")
  expect(antigravity).toContain("/mcp")
})
