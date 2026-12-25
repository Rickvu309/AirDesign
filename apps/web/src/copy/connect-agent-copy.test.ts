import { installLinesOf } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { connectChoices, type ConnectChoice } from "@/copy/connect-agent-copy"
import { commandOf, setupPromptOf } from "@/copy/connect-agent-lines"

const choices: readonly ConnectChoice[] = connectChoices
const ways = choices.flatMap((choice) => choice.ways)

it("names each way once", () => {
  expect(new Set(ways.map((way) => way.id)).size).toBe(ways.length)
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

it("tells a person with Claude Code open to restart it", () => {
  const claudeCode = ways.find((way) => way.id === "claude-code")
  expect(claudeCode).toHaveProperty("allow", expect.stringContaining("restart Claude Code if it is already open"))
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
