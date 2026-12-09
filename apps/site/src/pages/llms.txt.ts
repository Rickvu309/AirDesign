import type { APIRoute } from "astro"
import { renderLlmsTxt } from "../install/install-guide"

export const GET: APIRoute = () =>
  new Response(renderLlmsTxt(import.meta.env.PUBLIC_APP_ORIGIN), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
