import type { APIRoute } from "astro"
import { renderLlmsTxt } from "../install/install-guide"
import { appOrigin } from "../site/build-settings"

export const GET: APIRoute = () =>
  new Response(renderLlmsTxt(appOrigin()), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
