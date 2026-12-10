import { mcpRoutes } from "./mcp-routes.js"

export const installPagePath = "/mcp"

type InstallAgent = "claude-code" | "codex" | "antigravity"

export function mcpAddressOf(appOrigin: string): string {
  return appOrigin + mcpRoutes.mcp.path
}

export function claudeConnectLinkOf(address: string): string {
  return `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=AirDesign&connectorUrl=${encodeURIComponent(address)}`
}

export function installLinesOf(agent: InstallAgent, address: string): readonly string[] {
  switch (agent) {
    case "claude-code":
      return [`claude mcp add --transport http --scope user airdesign ${address}`, "claude mcp login airdesign"]
    case "codex":
      return [`codex mcp add airdesign --url ${address}`]
    case "antigravity":
      return [`agy mcp add --type http airdesign ${address}`]
  }
}
