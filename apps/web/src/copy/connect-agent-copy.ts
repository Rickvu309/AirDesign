export const connectAgentCopy = {
  title: "Connect an agent",
  body: "Your agent can make and edit your AirDesign files.",
  agents: "Agent",
  ways: "App",
  copy: "Copy",
  copyPrompt: "Copy prompt",
  copyFailed: "Unable to copy",
  copyManually: "Text selected. Copy it with your keyboard or selection menu.",
  addressStep: "Copy the address",
  commandStep: "Run this in your terminal",
  loadFailed: "Unable to load your address. Check your connection and try again.",
  connectedBody: "It can read and edit all your AirDesign files.",
} as const

export function promptStepOf(agent: string): string {
  return `Paste this into ${agent}`
}

export function addStepOf(agent: string): string {
  return `Add it in ${agent}`
}

export function allowStepOf(agent: string): string {
  return `Allow ${agent} in your browser`
}

export function waitingOf(agent: string): string {
  return `Waiting for ${agent} to connect.`
}

export function connectedOf(agent: string): string {
  return `${agent} is connected`
}

type AddressWay = {
  kind: "address"
  id: string
  add: string
  open?: { label: string; href: string }
}

type CommandWay = {
  kind: "command"
  id: "claude-code" | "codex"
  allow: string
}

type PromptWay = {
  kind: "prompt"
  id: "antigravity"
  allow: string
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
        add: "Add it as a custom connector, then select Allow.",
        open: { label: "Open Claude connectors", href: "https://claude.ai/customize/connectors" },
      },
      {
        id: "claude-code",
        tab: "Claude Code",
        name: "Claude Code",
        kind: "command",
        allow:
          "Your browser opens and asks if Claude Code can use AirDesign. Then restart Claude Code if it is already open.",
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
        add: "Add it as a custom MCP server, then select Allow.",
        open: { label: "Open ChatGPT plugins", href: "https://chatgpt.com/plugins" },
      },
      {
        id: "codex",
        tab: "Codex",
        name: "Codex",
        kind: "command",
        allow: "Your browser opens and asks if Codex can use AirDesign.",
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
        add: "Add it as a custom app, then select Allow.",
        open: { label: "Open Gemini apps", href: "https://gemini.google.com/apps" },
      },
      {
        id: "antigravity",
        tab: "Antigravity",
        name: "Antigravity",
        kind: "prompt",
        allow: "Antigravity adds AirDesign and tells you how to allow it in your browser.",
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
        add: "Add it as an MCP server, then select Allow.",
      },
    ],
  },
] as const satisfies readonly ConnectChoice[]
