import type { IncomingMessage } from "node:http"

import { readUrl } from "./platform/resource.js"
import { isLocalHost } from "./platform/start-settings.js"

type LinkOptions = { readonly showSignInLink?: boolean; readonly publicOrigin: string }

export function requireLocalLink(options: LinkOptions): void {
  if (options.showSignInLink === true && !isLocalHost(new URL(options.publicOrigin).hostname))
    throw new Error("showSignInLink needs a publicOrigin on localhost")
}

export function shownLink(
  options: LinkOptions,
  req: IncomingMessage,
  link: string | undefined,
): { readonly ok: true; readonly link?: string } {
  const host = readUrl(`http://${req.headers.host ?? ""}`)?.hostname
  const local = host !== undefined && isLocalHost(host)
  return options.showSignInLink === true && link !== undefined && local ? { ok: true, link } : { ok: true }
}
