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
  commandStep: "Run this in your terminal",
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

export function waitingOf(agent: string): string {
  return `Waiting for ${agent} to connect.`
}

export function connectedOf(agent: string): string {
  return `${agent} is connected`
}

type CommandAgent = "claude-code" | "codex"

export function commandOf(agent: CommandAgent, address: string): string {
  switch (agent) {
    case "claude-code":
      return `claude mcp add --transport http --scope user airdesign ${address}\nclaude mcp login airdesign`
    case "codex":
      return `codex mcp add airdesign --url ${address}`
  }
}

export function setupPromptOf(address: string): string {
  return `Set up the AirDesign MCP server for all projects now: run \`agy mcp add --type http airdesign ${address}\` (without the CLI, set \`mcpServers.airdesign\` in \`~/.gemini/config/mcp_config.json\` with \`url\` set to that address). It uses browser OAuth with no API key or headers. Then tell me to open MCP Servers (or \`/mcp\`) and authenticate \`airdesign\`.`
}

type AddressWay = {
  kind: "address"
  id: string
  add: string
  open?: { label: string; href: string }
}

type CommandWay = {
  kind: "command"
  id: CommandAgent
  allow: string
}

type PromptWay = {
  kind: "prompt"
  id: "antigravity"
  allow: string
}

export function runStepOf(way: CommandWay | PromptWay, name: string, address: string) {
  const text = (line: string) => (address === "" ? "" : line)
  return way.kind === "command"
    ? { title: connectAgentCopy.commandStep, text: text(commandOf(way.id, address)), label: connectAgentCopy.copy }
    : { title: promptStepOf(name), text: text(setupPromptOf(address)), label: connectAgentCopy.copyPrompt }
}

export type ConnectWay = (AddressWay | CommandWay | PromptWay) & {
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
      {
        id: "claude-code",
        tab: "Claude Code",
        name: "Claude Code",
        kind: "command",
        allow: "Your browser opens to sign in. If Claude Code is already open, restart it to see AirDesign.",
      },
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
      {
        id: "codex",
        tab: "Codex",
        name: "Codex",
        kind: "command",
        allow: "Your browser opens to sign in.",
      },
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
      {
        id: "antigravity",
        tab: "Antigravity",
        name: "Antigravity",
        kind: "prompt",
        allow: "Antigravity adds AirDesign and tells you how to sign in.",
      },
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
