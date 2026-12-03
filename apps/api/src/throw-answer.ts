import type { IncomingMessage, ServerResponse } from "node:http"
import * as Sentry from "@sentry/node"
import { sendJson } from "./http-response.js"
import type { ReportCrash } from "./signals/signals.js"

function causedByInput(error: unknown): boolean {
  if (error instanceof URIError) return true
  const code = failureCode(error)
  return code === "ERR_INVALID_URL" || /^22[0-9A-Z]{3}$/.test(code)
}

function failureCode(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) return "none"
  return typeof error.code === "string" ? error.code : "none"
}

type Failed = {
  readonly options: { readonly crash: ReportCrash }
  readonly req: IncomingMessage
  readonly res: ServerResponse
}

export function answerThrow({ options, req, res }: Failed, name: string, error: unknown): void {
  if (req.errored !== null) return
  if (causedByInput(error) && !res.headersSent) {
    sendJson(res, 400, { ok: false, refusal: "The request could not be read." })
    return
  }
  const kind = error instanceof Error ? error.name : "unknown"
  process.stderr.write(`api ${name} failed: ${kind} ${failureCode(error)}\n`)
  if (error instanceof Error && error.stack !== undefined) {
    options.crash({ source: "api", type: error.name, stack: error.stack, handled: true })
  }
  Sentry.captureException(error)
  if (res.headersSent) {
    res.destroy()
    return
  }
  sendJson(res, 500, { ok: false, refusal: "server" })
}
