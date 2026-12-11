import type { IncomingMessage, ServerResponse } from "node:http"

import { frontRoute, productVersion } from "@airdesign/catalog"

import { sendJson } from "./http-response.js"
import { vouchedByFront } from "./platform/forward-secret.js"

type HealthVisit = {
  readonly options: { readonly commit?: string | undefined }
  readonly req: IncomingMessage
  readonly res: ServerResponse
}

export const healthRoutes = [
  {
    method: "GET" as const,
    caller: "anyone" as const,
    path: "/health",
    serve: async ({ res }: HealthVisit) => sendJson(res, 200, { ok: true }),
  },
  {
    method: "GET" as const,
    caller: "anyone" as const,
    path: "/version",
    serve: async ({ options, res }: HealthVisit) =>
      sendJson(res, 200, { version: productVersion, commit: options.commit ?? "unknown" }),
  },
  {
    method: frontRoute.method,
    caller: "anyone" as const,
    path: frontRoute.path,
    serve: async ({ req, res }: HealthVisit) => {
      res.setHeader("cache-control", "no-store")
      sendJson(res, 200, { frontVouched: vouchedByFront(req.headers) })
    },
  },
]

export const startedLine = ({ port, commit }: { readonly port: number; readonly commit?: string | undefined }) =>
  `AirDesign ${productVersion}${commit === undefined ? "" : ` (commit ${commit})`} is listening on port ${String(port)}\n`
