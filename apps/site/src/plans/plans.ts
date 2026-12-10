import { holderContact } from "../legal/licence-config"

export type PlanFeature = {
  readonly words: string
  readonly planned?: boolean
  readonly arranged?: boolean
}

export type Plan = {
  readonly name: string
  readonly price: string
  readonly unit?: string
  readonly note: string
  readonly features: readonly PlanFeature[]
  readonly action?: { readonly label: string; readonly href: string }
  readonly more?: { readonly label: string; readonly href: string }
}

export const plannedMark = "Planned"
export const arrangedHeading = "By arrangement"

export const plans: readonly Plan[] = [
  {
    name: "Free",
    price: "$0",
    note: "Everything AirDesign does today.",
    features: [
      { words: "Make and edit decks in our app" },
      { words: "Aira, the agent in the app, with weekly usage that resets each Monday at 00:00 UTC" },
      { words: "Your own agent over MCP, such as Claude or Codex: free and never counted" },
      { words: "Export to PDF, PNG and PowerPoint" },
      { words: "Share a deck to view or edit, or with a present link" },
      { words: "Undo an agent's whole run for 7 days" },
      { words: "Or run all of it on your own machine, free and open source" },
    ],
    action: { label: "Start free", href: "/sign-in" },
  },
  {
    name: "Pro",
    price: "$12",
    unit: "per editor a month",
    note: "Viewers and agents are free.",
    features: [
      { words: "Everything in Free" },
      { words: "More Aira", planned: true },
      { words: "Longer history", planned: true },
      { words: "A workspace with editors, viewers and admins", planned: true },
      { words: "A shared brand kit, so every new deck starts on brand", planned: true },
      { words: "Locked templates", planned: true },
      { words: "Private fonts", planned: true },
    ],
  },
  {
    name: "Enterprise",
    price: "Talk to us",
    note: "AirDesign on your company's terms.",
    features: [
      { words: "Run it on your own server with Docker Compose" },
      { words: "Aira on your own Anthropic key, or any service that speaks Anthropic's API" },
      { words: "The agent skills, under the MIT License" },
      { words: "A private server we run for you", arranged: true },
      { words: "Embedding in your product", arranged: true },
      { words: "Single sign-on and audit export", arranged: true },
      { words: "A commercial licence and support terms", arranged: true },
    ],
    action: { label: "Write to us", href: `mailto:${holderContact}` },
    more: { label: "What Enterprise includes", href: "/enterprise" },
  },
]
