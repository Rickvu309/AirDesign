import { repository } from "../legal/licence-config"

export const footerLinks = [
  { label: "Pricing", href: "/pricing" },
  { label: "Enterprise", href: "/enterprise" },
  { label: "Licence", href: "/licence" },
  { label: "Source code", href: repository },
  { label: "Security", href: "/security" },
  { label: "Connect an agent", href: "/mcp" },
  { label: "Docs", href: "/docs" },
  { label: "Sign in", href: "/sign-in" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
] as const
