import { installLinesOf, installPagePath, mcpAddressOf } from "@airdesign/catalog"
import { docsPages } from "../docs/docs-pages"
import { canonicalUrlFor, pageMetadata, siteOrigin } from "../site/site-metadata"

export const installPageUrl = canonicalUrlFor(installPagePath)

export const installCopy = {
  heading: "AirDesign MCP server",
  about:
    "AirDesign is one studio where you and your agent design. Make a deck with Air Deck or a page with Air Page. It is free, and your agent works in it through its MCP server.",
  addressLabel: "MCP address",
  transport: "It is a remote MCP server over HTTP. You sign in with your browser, and there is no API key.",
  useHeading: "What your agent can do",
  use: "Your agent lists your files, makes a deck or a page from your notes, edits any slide or page and can undo its own work. Every edit lands in your AirDesign file, where you can see it and change it.",
  askHeading: "Things to ask",
  asks: [
    "Make a 6-slide quarterly business review for a coffee subscription company: revenue by month, three wins, risks, and the plan for next quarter. Use sample numbers.",
    "Make an A3 poster for a coffee tasting: Saturday at 10:00, 12 Harbour Street, free entry. Make the date the largest thing on the page.",
    "Undo the last change you made to the poster.",
  ],
  helpHeading: "If it does not work",
  help: [
    "Check that the address ends in /mcp.",
    "If your agent cannot reach AirDesign, remove the server, add it again and allow your agent when your browser opens.",
    "If your agent does not see a new tool, reconnect AirDesign in your agent's settings, then start a new chat.",
  ],
} as const

type InstallStep = { readonly name: string; readonly note: string; readonly lines: readonly string[] }

export function installStepsOf(appOrigin: string): {
  readonly address: string
  readonly steps: readonly InstallStep[]
} {
  const address = mcpAddressOf(appOrigin)
  return {
    address,
    steps: [
      {
        name: "Claude Code",
        note: "Run both lines in your terminal. The second opens your browser so you can allow Claude Code. Then restart Claude Code if it is already open.",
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
      ...(step.lines.length === 0 ? [] : ["", "```sh", ...step.lines, "```"]),
    ]),
    "",
    `## ${installCopy.useHeading}`,
    "",
    installCopy.use,
    "",
    `## ${installCopy.askHeading}`,
    "",
    ...installCopy.asks.map((ask) => `- ${ask}`),
    "",
    `## ${installCopy.helpHeading}`,
    "",
    ...installCopy.help.map((line) => `- ${line}`),
    "",
    "## Docs",
    "",
    `- [Install the AirDesign MCP server](${installPageUrl}): the same steps as a web page`,
    ...docsPages.map((page) => `- [${page.title}](${siteOrigin}/docs/${page.slug}.md): ${page.description}`),
    ...(["/pricing", "/licence", "/security", "/enterprise"] as const).map(
      (route) => `- [${pageMetadata[route].title}](${canonicalUrlFor(route)}): ${pageMetadata[route].description}`,
    ),
    "",
  ].join("\n")
}
