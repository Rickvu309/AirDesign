import type { IncomingHttpHeaders } from "node:http"

import { countryHeader, forwardSecretHeader, visitorAddressHeader } from "@airdesign/catalog"

import { sameSecret } from "./secrets.js"

const visitorHeaders = [
  countryHeader,
  visitorAddressHeader,
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "forwarded",
] as const

const vouched = new WeakSet<IncomingHttpHeaders>()

export function vouchedByFront(headers: IncomingHttpHeaders): boolean {
  return vouched.has(headers)
}

export function filterForwardedHeaders(headers: IncomingHttpHeaders, forwardSecret: string | undefined): void {
  const given = headers[forwardSecretHeader]
  delete headers[forwardSecretHeader]
  if (forwardSecret === undefined) return
  const trusted = typeof given === "string" && sameSecret(given, forwardSecret)
  if (trusted) {
    vouched.add(headers)
    return
  }
  for (const name of visitorHeaders) {
    delete headers[name]
  }
}
