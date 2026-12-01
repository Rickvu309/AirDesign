export const connectAgentCopy = {
  title: "Connect an agent",
  body: "Your agent can make and edit your decks.",
  agents: "Agent",
  ways: "App",
  copy: "Copy",
  copyPrompt: "Copy prompt",
  copyFailed: "Unable to copy",
  copyManually: "Text selected. Copy it with your keyboard or selection menu.",
  addressStep: "Copy the address",
  allowStep: "Choose Allow",
  loadFailed: "Unable to load your address. Check your connection and try again.",
  connectedBody: "It can read and edit all your decks.",
} as const

export function promptStepOf(agent: string): string {
  return `Paste this into ${agent}`
}

export function addStepOf(agent: string): string {
  return `Add it in ${agent}`
}

export function signInStepOf(agent: string): string {
  return `${agent} adds AirDesign and tells you how to sign in.`
}

export function waitingOf(agent: string): string {
  return `Waiting for ${agent} to connect.`
}

export function connectedOf(agent: string): string {
  return `${agent} is connected`
}

export type PromptAgent = "claude-code" | "codex" | "antigravity"

export function setupPromptOf(agent: PromptAgent, address: string): string {
  switch (agent) {
    case "claude-code":
      return `Set up the AirDesign MCP server for all projects now: run \`claude mcp add --transport http --scope user airdesign ${address}\` (if it exists, run \`claude mcp remove airdesign\` first; without the CLI, set \`mcpServers.airdesign\` in \`~/.claude.json\` to \`type: "http"\` and that URL). It uses browser OAuth with no API key or headers. Then tell me to sign in with \`/mcp\` or \`claude mcp login airdesign\` in a terminal.`
    case "codex":
      return `Set up the AirDesign MCP server for all projects now: run \`codex mcp add airdesign --url ${address}\` (if it exists, run \`codex mcp remove airdesign\` first; without the CLI, set \`[mcp_servers.airdesign]\` with \`url\` in \`~/.codex/config.toml\`). It uses browser OAuth with no API key or token, so run \`codex mcp login airdesign\` to open sign-in. If no browser opens, share the link or tell me to run it in a terminal.`
    case "antigravity":
      return `Set up the AirDesign MCP server for all projects now: run \`agy mcp add --type http airdesign ${address}\` (without the CLI, set \`mcpServers.airdesign\` in \`~/.gemini/config/mcp_config.json\` with \`url\` set to that address). It uses browser OAuth with no API key or headers. Then tell me to open MCP Servers (or \`/mcp\`) and authenticate \`airdesign\`.`
  }
}

type AddressWay = {
  kind: "address"
  id: string
  add: string
  open?: { label: string; href: string }
}

type PromptWay = {
  kind: "prompt"
  id: PromptAgent
}

export type ConnectWay = (AddressWay | PromptWay) & {
  tab: string
  name: string
}

export type ConnectMark = "claude" | "chatgpt" | "gemini" | "antigravity" | "other"

export type ConnectChoice = {
  id: string
  name: string
  mark: ConnectMark
  ways: readonly ConnectWay[]
}

export const connectChoices = [
  {
    id: "claude",
    name: "Claude",
    mark: "claude",
    ways: [
      {
        id: "claude-app",
        tab: "Claude app",
        name: "Claude",
        kind: "address",
        add: "Add it as a custom connector, then choose Allow.",
        open: { label: "Open Claude connectors", href: "https://claude.ai/customize/connectors" },
      },
      { id: "claude-code", tab: "Claude Code", name: "Claude Code", kind: "prompt" },
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    mark: "chatgpt",
    ways: [
      {
        id: "chatgpt-app",
        tab: "ChatGPT app",
        name: "ChatGPT",
        kind: "address",
        add: "Add it as a custom MCP server, then choose Allow.",
        open: { label: "Open ChatGPT plugins", href: "https://chatgpt.com/plugins" },
      },
      { id: "codex", tab: "Codex", name: "Codex", kind: "prompt" },
    ],
  },
  {
    id: "gemini",
    name: "Gemini",
    mark: "gemini",
    ways: [
      {
        id: "gemini-app",
        tab: "Gemini app",
        name: "Gemini",
        kind: "address",
        add: "Add it as a custom app, then choose Allow.",
        open: { label: "Open Gemini apps", href: "https://gemini.google.com/apps" },
      },
      { id: "antigravity", tab: "Antigravity", name: "Antigravity", kind: "prompt" },
    ],
  },
  {
    id: "other",
    name: "Other",
    mark: "other",
    ways: [
      {
        id: "other",
        tab: "Other",
        name: "your agent",
        kind: "address",
        add: "Add it as an MCP server, then choose Allow.",
      },
    ],
  },
] as const satisfies readonly ConnectChoice[]
