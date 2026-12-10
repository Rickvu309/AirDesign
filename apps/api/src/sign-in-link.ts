import type { IncomingMessage } from "node:http"

import { readUrl } from "./platform/resource.js"
import { isLocalHost } from "./platform/start-settings.js"

const proxyHeaders = ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-real-ip", "via"] as const

type LinkOptions = { readonly showSignInLink?: boolean; readonly publicOrigin: string }

export type EmailAnswer = { readonly ok: true; readonly link?: string; readonly mailInLog?: true }

export function requireLocalLink(options: LinkOptions): void {
  if (options.showSignInLink === true && !isLocalHost(new URL(options.publicOrigin).hostname))
    throw new Error("showSignInLink needs a publicOrigin on localhost")
}

export function localAsk(options: LinkOptions, req: IncomingMessage): boolean {
  const host = readUrl(`http://${req.headers.host ?? ""}`)?.hostname
  const proxied = proxyHeaders.some((name) => req.headers[name] !== undefined)
  return options.showSignInLink === true && host !== undefined && isLocalHost(host) && !proxied
}

export function emailAnswer(local: boolean, first: boolean, link: string | undefined): EmailAnswer {
  if (!local) return { ok: true }
  return first && link !== undefined ? { ok: true, link } : { ok: true, mailInLog: true }
}
