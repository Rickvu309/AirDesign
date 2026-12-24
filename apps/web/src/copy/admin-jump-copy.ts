import { adminPlural } from "./admin-copy"

export const adminJumpCopy = {
  title: "Find a person or page",
  find: "Find",
  field: "Name, email or page",
  keys: { mac: "⌘K", other: "Ctrl K" },
  pages: "Pages",
  people: "People",
  recent: "Last active",
  loading: "Loading people.",
  failed: "Unable to load people. Check your connection and try again.",
} as const

export function adminJumpNoAccount(email: string): string {
  return `No account has the email ${email}.`
}

export function adminJumpNothing(words: string): string {
  return `Nothing matches “${words}”.`
}

export function adminJumpFound(count: number): string {
  return adminPlural(count, "result")
}

export function adminJumpAll(words: string): string {
  return `See everyone matching “${words}”`
}
