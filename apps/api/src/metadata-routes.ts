import type { ServerResponse } from "node:http"
import { mcpRoutes } from "@airdesign/catalog"

import { sendJson } from "./http-response.js"
import { authorizationMetadata, resourceMetadata } from "./oauth/discovery.js"

type Visit = {
  readonly options: Parameters<typeof resourceMetadata>[0] & Parameters<typeof authorizationMetadata>[0]
  readonly res: ServerResponse
}

const metadata = (path: string, read: (options: Visit["options"]) => unknown) => ({
  method: "GET" as const,
  caller: "anyone" as const,
  path,
  serve: async ({ options, res }: Visit): Promise<void> => sendJson(res, 200, read(options)),
})

export const metadataRoutes = [
  metadata(mcpRoutes.resourceMetadata.path, resourceMetadata),
  metadata(mcpRoutes.resourceMetadataByPath.path, resourceMetadata),
  metadata(mcpRoutes.authorizationMetadata.path, authorizationMetadata),
]
