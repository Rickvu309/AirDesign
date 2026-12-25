import { signInPaths, signOutPaths } from "@airdesign/catalog"
import { docsPageOf, docsPages, type DocsRoute } from "../docs/docs-pages"

export const siteOrigin = "https://airdesign.app"
export const siteName = "AirDesign"

export const socialCard = {
  path: "/og-image.png",
  url: `${siteOrigin}/og-image.png`,
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "AirDesign: Make decks and pages. Aira snaps the headline straight onto the baseline. AirDesign is one studio where you and your agent design. Free forever.",
} as const

const organizationLogo = `${siteOrigin}/apple-touch-icon.png`

export type SiteRoute =
  | "/"
  | "/sign-in"
  | "/sign-in/check"
  | "/sign-in/expired"
  | "/sign-in/elsewhere"
  | "/privacy"
  | "/terms"
  | "/mcp"
  | "/pricing"
  | "/licence"
  | "/security"
  | "/enterprise"

export type PageRoute = SiteRoute | DocsRoute

export type PageMetadata = {
  readonly route: PageRoute
  readonly indexable: boolean
  readonly title: string
  readonly description: string
  readonly shareTitle?: string
  readonly shareDescription?: string
}

export const pageMetadata: Record<SiteRoute, PageMetadata> = {
  "/": {
    route: "/",
    indexable: true,
    title: "AirDesign: free AI deck and page design with Claude and Codex",
    description:
      "Make a deck with Air Deck or a page with Air Page, free in your browser. Work with Aira, Claude or Codex. Export to PDF and PNG, or a deck to PowerPoint.",
    shareTitle: "AirDesign: free AI deck and page design",
    shareDescription:
      "So clear the CEO puts the phone down. Make a deck or a page with Aira, Claude, or Codex and export to PDF for free.",
  },
  "/sign-in": {
    route: "/sign-in",
    indexable: true,
    title: "Sign in to AirDesign",
    description:
      "Sign in or create your free AirDesign account with your email to make decks and pages with Aira, Claude, or Codex.",
    shareTitle: "Sign in to AirDesign",
    shareDescription: "Sign in or create your free AirDesign account with your email.",
  },
  "/sign-in/check": {
    route: "/sign-in/check",
    indexable: false,
    title: "Check your email to sign in to AirDesign",
    description: "Enter the 6-digit code or open the sign-in link sent to your email.",
  },
  "/sign-in/expired": {
    route: "/sign-in/expired",
    indexable: false,
    title: "This AirDesign sign-in link no longer works",
    description: "Request a new sign-in link to access your AirDesign account.",
  },
  "/sign-in/elsewhere": {
    route: "/sign-in/elsewhere",
    indexable: false,
    title: "Finish signing in to AirDesign where you started",
    description: "An AirDesign sign-in link works only in the browser that asked for it.",
  },
  "/privacy": {
    route: "/privacy",
    indexable: true,
    title: "AirDesign Privacy Policy",
    description: "How AirDesign handles your email, decks, pages, uploaded files, and Aira turns.",
  },
  "/terms": {
    route: "/terms",
    indexable: true,
    title: "AirDesign Terms of Service",
    description: "Terms of Service for using AirDesign, Aira, and connected MCP agents.",
  },
  "/mcp": {
    route: "/mcp",
    indexable: true,
    title: "Install the AirDesign MCP server for Claude Code and Codex",
    description:
      "Connect Claude Code, Codex, Antigravity or any MCP agent to AirDesign. A remote server over HTTP with browser sign-in and no API key.",
  },
  "/pricing": {
    route: "/pricing",
    indexable: true,
    title: "AirDesign plans: Free, Pro and Enterprise",
    description: "What is free in AirDesign today, what Pro will add, and what a company can arrange.",
  },
  "/licence": {
    route: "/licence",
    indexable: true,
    title: "AirDesign licence in plain words",
    description:
      "What the MIT License lets a company do with AirDesign, the two things it asks, and what it does not cover.",
  },
  "/security": {
    route: "/security",
    indexable: true,
    title: "AirDesign security and data",
    description:
      "Where AirDesign keeps data, who processes it, what is recorded about agent edits, and how to report a fault.",
  },
  "/enterprise": {
    route: "/enterprise",
    indexable: true,
    title: "AirDesign for companies",
    description:
      "Run AirDesign on your own server with your own model key today, and what a company can arrange with us.",
  },
}

const allRoutes = Object.keys(pageMetadata) as SiteRoute[]

export function metadataOf(route: PageRoute): PageMetadata {
  const page = docsPageOf(route)
  if (page !== undefined) return { route, indexable: true, title: page.title, description: page.description }
  return pageMetadata[route as SiteRoute]
}

export function canonicalUrlFor(route: PageRoute): string {
  return route === "/" ? `${siteOrigin}/` : `${siteOrigin}${route}/`
}

export function indexableRoutes(): PageRoute[] {
  return [...allRoutes.filter((route) => pageMetadata[route].indexable), ...docsPages.map((page) => page.route)]
}

export function renderRobotsTxt(): string {
  const disallowed = [...signInPaths, ...signOutPaths, "/version"]
  return [
    "User-agent: *",
    "Allow: /",
    ...disallowed.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${siteOrigin}/sitemap.xml`,
    "",
  ].join("\n")
}

export function renderSitemapXml(): string {
  const entries = indexableRoutes()
    .map((route) => `  <url>\n    <loc>${canonicalUrlFor(route)}</loc>\n  </url>`)
    .join("\n")
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    "</urlset>",
    "",
  ].join("\n")
}

export function structuredDataFor(route: PageRoute): Record<string, unknown> | null {
  if (route !== "/") return null
  const home = pageMetadata["/"]
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteOrigin}/#organization`,
        name: siteName,
        url: `${siteOrigin}/`,
        logo: organizationLogo,
      },
      {
        "@type": "WebSite",
        "@id": `${siteOrigin}/#website`,
        name: siteName,
        url: `${siteOrigin}/`,
        description: home.description,
        publisher: { "@id": `${siteOrigin}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${siteOrigin}/#app`,
        name: siteName,
        url: `${siteOrigin}/`,
        applicationCategory: "DesignApplication",
        operatingSystem: "Web",
        description: home.description,
        image: socialCard.url,
        publisher: { "@id": `${siteOrigin}/#organization` },
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
      },
    ],
  }
}
