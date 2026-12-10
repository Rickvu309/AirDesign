import { claudeConnectLinkOf, installLinesOf } from "@airdesign/catalog"

export function commandOf(agent: "claude-code" | "codex", address: string): string {
  return installLinesOf(agent, address).join("\n")
}

export function setupPromptOf(address: string): string {
  return `Set up the AirDesign MCP server for all projects now: run \`${installLinesOf("antigravity", address).join(" && ")}\` (without the CLI, set \`mcpServers.airdesign\` in \`~/.gemini/config/mcp_config.json\` with \`url\` set to that address). It uses browser OAuth with no API key or headers. Then tell me to open MCP Servers (or \`/mcp\`) and authenticate \`airdesign\`.`
}

export function claudeLinkOf(address: string): string {
  return claudeConnectLinkOf(address)
}
