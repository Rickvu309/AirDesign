import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  canonicalUrlFor,
  indexableRoutes,
  metadataOf,
  pageMetadata,
  renderRobotsTxt,
  renderSitemapXml,
  siteOrigin,
  socialCard,
  structuredDataFor,
  type SiteRoute,
} from "./site-metadata"

const siteFile = (relativePath: string) => readFileSync(new URL(`../../${relativePath}`, import.meta.url))

describe("site metadata", () => {
  it("builds canonical URLs matching Cloudflare's trailing-slash served URLs on https://airdesign.app", () => {
    expect(canonicalUrlFor("/")).toBe("https://airdesign.app/")
    expect(canonicalUrlFor("/sign-in")).toBe("https://airdesign.app/sign-in/")
    expect(canonicalUrlFor("/privacy")).toBe("https://airdesign.app/privacy/")
    expect(canonicalUrlFor("/terms")).toBe("https://airdesign.app/terms/")
  })

  it("keeps titles and descriptions concise and unique across indexable routes", () => {
    const routes = indexableRoutes()
    expect(routes).toEqual([
      "/",
      "/sign-in",
      "/privacy",
      "/terms",
      "/mcp",
      "/pricing",
      "/licence",
      "/security",
      "/enterprise",
      "/docs",
      "/docs/person",
      "/docs/page",
      "/docs/agent",
      "/docs/developer",
      "/docs/tools",
      "/docs/routes",
      "/docs/settings",
    ])

    const titles = new Set<string>()
    const descriptions = new Set<string>()
    for (const route of routes) {
      const meta = metadataOf(route)
      expect(meta.title.length, `${route} title`).toBeGreaterThanOrEqual(15)
      expect(meta.title.length, `${route} title`).toBeLessThanOrEqual(65)
      expect(meta.description.length, `${route} description`).toBeGreaterThanOrEqual(50)
      expect(meta.description.length, `${route} description`).toBeLessThanOrEqual(160)
      titles.add(meta.title)
      descriptions.add(meta.description)
    }
    expect(titles.size).toBe(routes.length)
    expect(descriptions.size).toBe(routes.length)
  })

  it("names both a deck and a page to a search result, a share card and structured data", () => {
    const home = pageMetadata["/"]
    const graph = (structuredDataFor("/") as { "@graph": { description?: string }[] })["@graph"]
    const described = graph.flatMap(({ description }) => (description === undefined ? [] : [description]))
    expect(described).toHaveLength(2)
    for (const words of [
      `${home.title} ${home.description}`,
      `${home.shareTitle} ${home.shareDescription}`,
      ...described,
    ]) {
      expect(words).toMatch(/\bdeck\b/i)
      expect(words).toMatch(/\bpage\b/i)
    }
  })

  it("marks transactional sign-in states as non-indexable", () => {
    const hidden: SiteRoute[] = ["/sign-in/check", "/sign-in/expired", "/sign-in/elsewhere"]
    for (const route of hidden) {
      expect(pageMetadata[route].indexable).toBe(false)
    }
  })

  it("publishes robots.txt with sitemap pointer, disallows API routes, and lets crawlers read noindex pages", () => {
    const robots = renderRobotsTxt()
    expect(robots).toContain("User-agent: *")
    expect(robots).toContain("Allow: /")
    expect(robots).not.toContain("Disallow: /sign-in/check")
    expect(robots).not.toContain("Disallow: /sign-in/expired")
    expect(robots).toContain("Disallow: /sign-in/email")
    expect(robots).toContain("Disallow: /sign-in/code")
    expect(robots).toContain("Disallow: /sign-in/link")
    expect(robots).toContain("Disallow: /sign-out")
    expect(robots).toContain("Disallow: /version")
    expect(robots).toContain(`Sitemap: ${siteOrigin}/sitemap.xml`)
  })

  it("publishes sitemap.xml containing only canonical indexable URLs", () => {
    const xml = renderSitemapXml()
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')
    expect(xml).toContain("<loc>https://airdesign.app/</loc>")
    expect(xml).toContain("<loc>https://airdesign.app/sign-in/</loc>")
    expect(xml).toContain("<loc>https://airdesign.app/privacy/</loc>")
    expect(xml).toContain("<loc>https://airdesign.app/terms/</loc>")
    expect(xml).toContain("<loc>https://airdesign.app/mcp/</loc>")
    expect(xml).not.toContain("/sign-in/check")
    expect(xml).not.toContain("/sign-in/expired")
  })

  it("emits Organization, WebSite, and free SoftwareApplication JSON-LD on the home route only", () => {
    const homeData = structuredDataFor("/")
    expect(homeData).not.toBeNull()
    const graph = (homeData as { "@graph": Record<string, unknown>[] })["@graph"]
    expect(graph.map((node) => node["@type"])).toEqual(["Organization", "WebSite", "SoftwareApplication"])
    const org = graph[0] as Record<string, unknown>
    expect(org.logo).toBe("https://airdesign.app/apple-touch-icon.png")
    const app = graph[2] as { offers: { price: string; priceCurrency: string }; image: string }
    expect(app.offers.price).toBe("0")
    expect(app.offers.priceCurrency).toBe("USD")
    expect(app.image).toBe(socialCard.url)

    expect(structuredDataFor("/privacy")).toBeNull()
    expect(structuredDataFor("/terms")).toBeNull()
    expect(structuredDataFor("/sign-in")).toBeNull()
  })

  it("ships a 1200x630 PNG social card under WhatsApp's 300 KB limit with explicit headers", () => {
    const png = siteFile(`public${socialCard.path}`)
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    expect(png.readUInt32BE(16)).toBe(1200)
    expect(png.readUInt32BE(20)).toBe(630)
    expect(png.length).toBeLessThanOrEqual(300_000)

    const headers = siteFile("public/_headers").toString("utf8")
    expect(headers).toContain(`${socialCard.path}\n  Content-Type: image/png`)
    expect(headers).toContain("/robots.txt\n  Content-Type: text/plain; charset=utf-8")
    expect(headers).toContain("/sitemap.xml\n  Content-Type: application/xml; charset=utf-8")
    expect(headers).toContain("/llms.txt\n  Content-Type: text/plain; charset=utf-8")
  })

  it("serves the MCP Registry's proof that the site owns its domain, as plain text", () => {
    expect(siteFile("public/.well-known/mcp-registry-auth").toString("utf8")).toBe(
      "v=MCPv1; k=ed25519; p=fdjnSVMOz/7k8pPCmSKWukT8XERXFCXXNr3PnOLoQ18=\n",
    )
    expect(siteFile("public/_headers").toString("utf8")).toContain(
      "/.well-known/mcp-registry-auth\n  Content-Type: text/plain; charset=utf-8",
    )
  })

  it("configures Astro with the canonical site origin", () => {
    const config = siteFile("astro.config.mjs").toString("utf8")
    expect(config).toContain(`site: "${siteOrigin}"`)
  })
})
