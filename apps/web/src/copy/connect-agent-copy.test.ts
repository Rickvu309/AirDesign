import { installLinesOf } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { allowStepOf, connectChoices, type ConnectChoice } from "@/copy/connect-agent-copy"
import { claudeLinkOf, commandOf, setupPromptOf } from "@/copy/connect-agent-lines"

const choices: readonly ConnectChoice[] = connectChoices
const ways = choices.flatMap((choice) => choice.ways)

it("offers Claude, ChatGPT, Gemini and Other, in that order", () => {
  expect(choices.map((choice) => choice.name)).toEqual(["Claude", "ChatGPT", "Gemini", "Other"])
})

it("gives Claude Code and Codex a terminal command, Antigravity a prompt and every app the address", () => {
  const kinds = Object.fromEntries(ways.map((way) => [way.tab, way.kind]))
  expect(kinds).toEqual({
    "Claude app": "install",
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
  expect(links).toEqual(["https://chatgpt.com/plugins", "https://gemini.google.com/apps"])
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

it("names the agent and the browser in the allow step", () => {
  expect(allowStepOf("Claude Code")).toBe("Allow Claude Code in your browser")
  expect(allowStepOf("Codex")).toBe("Allow Codex in your browser")
  expect(allowStepOf("Antigravity")).toBe("Allow Antigravity in your browser")
})

it("says the browser asks to let the agent use AirDesign, and tells a person with Claude Code open to restart it", () => {
  const allows = Object.fromEntries(
    ways.flatMap((way) => (way.kind === "command" || way.kind === "prompt" ? [[way.tab, way.allow]] : [])),
  )
  expect(allows).toEqual({
    "Claude Code":
      "Your browser opens and asks if Claude Code can use AirDesign. Then restart Claude Code if it is already open.",
    Codex: "Your browser opens and asks if Codex can use AirDesign.",
    Antigravity: "Antigravity adds AirDesign and tells you how to allow it in your browser.",
  })
})

it("adds AirDesign to Claude from one link, with no address to copy", () => {
  const [app] = choices[0].ways
  expect(app).toMatchObject({
    kind: "install",
    add: "Claude opens with AirDesign filled in. Add the connector, then connect it.",
    open: "Open Claude",
    allow: "Your browser asks if Claude can use AirDesign. It then works in the Claude app and in Claude Code.",
  })
  expect(claudeLinkOf(address)).toBe(
    "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=AirDesign&connectorUrl=https%3A%2F%2Fstudio.airdesign.app%2Fmcp",
  )
})

it("gives a person with Claude Code on the web the same link inside one sentence, and a new session", () => {
  const code = choices[0].ways[1]
  const web = code.kind === "command" ? code.web : undefined
  expect(web).toEqual({
    text: "For Claude Code on the web, add AirDesign to Claude instead, then start a new session.",
    link: "add AirDesign to Claude",
  })
  expect(web?.text.split(web.link)).toHaveLength(2)
  expect(ways.filter((way) => way.kind === "command" && way.web !== undefined)).toEqual([code])
})

it("ends each app's add step with select Allow", () => {
  const adds = ways.flatMap((way) => (way.kind === "address" ? [way.add] : []))
  expect(adds).toEqual([
    "Add it as a custom MCP server, then select Allow.",
    "Add it as a custom app, then select Allow.",
    "Add it as an MCP server, then select Allow.",
  ])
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
