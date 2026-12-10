import { acceptedDomain, acceptedOrigin } from "./start-settings.js"

export function requireOrigin(name: string, value: string): void {
  if (!acceptedOrigin(value)) throw new Error(`${name} is not an https origin, or an http origin on localhost`)
}

export function requireDomain(cookieDomain: string | undefined): void {
  if (cookieDomain === undefined) return
  if (!acceptedDomain(cookieDomain)) throw new Error("cookieDomain is not a plain host name")
}
