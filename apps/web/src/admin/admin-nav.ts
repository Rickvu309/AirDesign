import { adminPaths } from "@airdesign/catalog"
import type { MouseEvent } from "react"

export type AdminNavigate = (path: string) => void

export type AdminRoute =
  | { readonly view: "overview" }
  | { readonly view: "people" }
  | { readonly view: "waitlist" }
  | { readonly view: "feedback" }
  | { readonly view: "aira" }
  | { readonly view: "health" }
  | { readonly view: "storage" }
  | { readonly view: "agents" }
  | { readonly view: "changes" }
  | { readonly view: "person"; readonly email: string }

export function adminRoute(path: string): AdminRoute | undefined {
  if (path === adminPaths.overview) return { view: "overview" }
  if (path === adminPaths.people) return { view: "people" }
  if (path === adminPaths.waitlist) return { view: "waitlist" }
  if (path === adminPaths.feedback) return { view: "feedback" }
  if (path === adminPaths.aira) return { view: "aira" }
  if (path === adminPaths.health) return { view: "health" }
  if (path === adminPaths.storage) return { view: "storage" }
  if (path === adminPaths.agents) return { view: "agents" }
  if (path === adminPaths.changes) return { view: "changes" }
  if (!path.startsWith(adminPaths.person)) return undefined
  const rest = path.slice(adminPaths.person.length)
  if (rest === "" || rest.includes("/")) return undefined
  try {
    return { view: "person", email: decodeURIComponent(rest) }
  } catch {
    return undefined
  }
}

export function personPath(email: string): string {
  return `${adminPaths.person}${encodeURIComponent(email)}`
}

export function followLink(navigate: AdminNavigate) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    navigate(event.currentTarget.getAttribute("href") ?? adminPaths.overview)
  }
}

export function displayName(person: { name: string; email: string }): string {
  return person.name.trim() === "" ? (person.email.split("@")[0] ?? person.email) : person.name
}

export const adminText = {
  body: "text-[length:var(--type-body)] leading-5 text-foreground",
  dense: "text-[length:var(--type-dense)] leading-ui-tight text-muted-foreground",
  figure: "text-[length:var(--type-title)] leading-8 font-semibold tracking-page-title text-foreground tabular-nums",
} as const

export const adminRow =
  "flex items-start justify-between gap-4 py-2.5 shadow-[inset_0_-1px_0_0_var(--line)] first:pt-0 last:pb-0 last:shadow-none"

export const adminReach = "max-md:after:absolute max-md:after:-inset-x-1 max-md:after:-inset-y-3"
