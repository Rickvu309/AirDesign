import type { AdminNavigate } from "./admin-nav"

const key = "airdesign.admin.trail"

export type AdminPlace = {
  readonly place: number
  readonly total: number
  readonly previous: string | undefined
  readonly next: string | undefined
}

export function keepTrail(emails: readonly string[]): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(emails))
  } catch {
    return
  }
}

export function openingFrom(people: readonly { readonly email: string }[], navigate: AdminNavigate): AdminNavigate {
  return (path) => {
    navigate(path)
    keepTrail(people.map((person) => person.email))
  }
}

function trail(): readonly unknown[] {
  try {
    const kept: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? "[]")
    return Array.isArray(kept) ? kept : []
  } catch {
    return []
  }
}

export function placeInTrail(email: string): AdminPlace | undefined {
  const emails = trail().filter((each) => typeof each === "string")
  const at = emails.indexOf(email)
  return at === -1 ? undefined : { place: at + 1, total: emails.length, previous: emails[at - 1], next: emails[at + 1] }
}
