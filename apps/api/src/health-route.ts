import type { ServerResponse } from "node:http"

import { productVersion } from "@airdesign/catalog"

import { sendJson } from "./http-response.js"

type HealthVisit = { readonly options: { readonly commit?: string | undefined }; readonly res: ServerResponse }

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
]

export const startedLine = ({ port, commit }: { readonly port: number; readonly commit?: string | undefined }) =>
  `AirDesign ${productVersion}${commit === undefined ? "" : ` (commit ${commit})`} is listening on port ${String(port)}\n`
