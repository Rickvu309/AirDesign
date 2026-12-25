import { holderContact } from "../legal/licence-config"

export type PlanFeature = {
  readonly words: string
  readonly planned?: boolean
  readonly arranged?: boolean
}

export type Plan = {
  readonly name: string
  readonly price: string
  readonly note: string
  readonly features: readonly PlanFeature[]
  readonly action?: { readonly label: string; readonly href: string }
  readonly more?: { readonly label: string; readonly href: string }
  readonly waitlist?: boolean
}

export const plannedHeading = "Planned"
export const arrangedHeading = "By arrangement"

export const plans: readonly Plan[] = [
  {
    name: "Free",
    price: "$0",
    note: "It's all of AirDesign, and it's yours from the very first slide.",
    features: [
      { words: "Design decks and pages in the full editor" },
      { words: "Create with Aira, with usage renewed weekly" },
      { words: "Bring your own agent, like Claude or Codex" },
      { words: "Export to PDF and PNG, and decks to PowerPoint" },
      { words: "Share a link to view or edit, or present a deck" },
      { words: "Undo an agent's work for up to seven days" },
      { words: "Host it yourself, because it's open source" },
    ],
    action: { label: "Start free", href: "/sign-in" },
  },
  {
    name: "Pro",
    price: "Not yet",
    note: "We're still designing this one, and it will be worth the wait.",
    features: [
      { words: "Everything in Free" },
      { words: "More Aira", planned: true },
      { words: "Longer undo history", planned: true },
      { words: "A workspace for your team", planned: true },
      { words: "A shared brand kit", planned: true },
      { words: "Templates you can lock", planned: true },
      { words: "Your own fonts", planned: true },
    ],
    waitlist: true,
  },
  {
    name: "Enterprise",
    price: "Talk to us",
    note: "Run AirDesign on your own server, with your own key, on your own terms.",
    features: [
      { words: "Run it on your own server with Docker Compose" },
      { words: "Power Aira with your own Anthropic key" },
      { words: "Change the code and keep your changes private" },
      { words: "A private server we run for you", arranged: true },
      { words: "AirDesign embedded in your product", arranged: true },
      { words: "Single sign-on and audit export", arranged: true },
      { words: "Support on agreed terms", arranged: true },
    ],
    action: { label: "Write to us", href: `mailto:${holderContact}` },
    more: { label: "What Enterprise includes", href: "/enterprise" },
  },
]
