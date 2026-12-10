import { claudeConnectLinkOf, installLinesOf, installPagePath, mcpAddressOf } from "@airdesign/catalog"
import { canonicalUrlFor } from "../site/site-metadata"

export const installPageUrl = canonicalUrlFor(installPagePath)

export const installCopy = {
  heading: "AirDesign MCP server",
  about: "AirDesign is a free deck design app. Your agent makes and edits your decks through its MCP server.",
  addressLabel: "MCP address",
  transport: "It is a remote MCP server over HTTP. You sign in with your browser, and there is no API key.",
} as const

type InstallStep = {
  readonly name: string
  readonly note: string
  readonly lines: readonly string[]
  readonly link?: { readonly label: string; readonly href: string }
}

export function installStepsOf(appOrigin: string): {
  readonly address: string
  readonly steps: readonly InstallStep[]
} {
  const address = mcpAddressOf(appOrigin)
  return {
    address,
    steps: [
      {
        name: "Claude",
        note: "Open this link, add the connector, then connect it and allow Claude in your browser. AirDesign then works in the Claude app and in Claude Code, on the web too.",
        lines: [],
        link: { label: "Add AirDesign to Claude", href: claudeConnectLinkOf(address) },
      },
      {
        name: "Claude Code",
        note: "Run both lines in your terminal. The second opens your browser so you can allow Claude Code. Then restart Claude Code if it is already open. For Claude Code on the web, use the Claude link above instead, then start a new session.",
        lines: installLinesOf("claude-code", address),
      },
      {
        name: "Codex",
        note: "Run this line in your terminal. Your browser opens so you can allow Codex.",
        lines: installLinesOf("codex", address),
      },
      {
        name: "Antigravity",
        note: "Run this line in your terminal. Then type /mcp in Antigravity and authenticate airdesign.",
        lines: installLinesOf("antigravity", address),
      },
      {
        name: "Any other agent",
        note: "Add the address as a remote MCP server, then allow your agent when your browser opens.",
        lines: [],
      },
    ],
  }
}

export function renderLlmsTxt(appOrigin: string): string {
  const { address, steps } = installStepsOf(appOrigin)
  return [
    "# AirDesign",
    "",
    `> ${installCopy.about}`,
    "",
    `${installCopy.addressLabel}: ${address}`,
    "",
    installCopy.transport,
    ...steps.flatMap((step) => [
      "",
      `## ${step.name}`,
      "",
      step.note,
      ...(step.link === undefined ? [] : ["", `[${step.link.label}](${step.link.href})`]),
      ...(step.lines.length === 0 ? [] : ["", "```sh", ...step.lines, "```"]),
    ]),
    "",
    "## Docs",
    "",
    `- [Install the AirDesign MCP server](${installPageUrl}): the same steps as a web page`,
    "",
  ].join("\n")
}
