import type { AdminVisits } from "@airdesign/catalog"

export const sampleVisits: AdminVisits = {
  total: 214,
  sites: [
    { site: null, visits: 121 },
    { site: "google.com", visits: 48 },
    { site: "news.ycombinator.com", visits: 27 },
    { site: "github.com", visits: 12 },
    { site: "chatgpt.com", visits: 6 },
  ],
  pages: [
    { page: "/", visits: 152 },
    { page: "/mcp/", visits: 31 },
    { page: "/pricing/", visits: 17 },
    { page: "/docs/", visits: 9 },
    { page: "/enterprise/", visits: 5 },
  ],
}
