import type { APIRoute } from "astro"
import { renderSitemapXml } from "../site/site-metadata"

export const GET: APIRoute = () =>
  new Response(renderSitemapXml(), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  })
