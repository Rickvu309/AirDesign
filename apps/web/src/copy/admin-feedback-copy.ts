import { adminWho } from "./admin-changes-copy"
import { adminDay, adminWhen } from "./admin-copy"

export const adminFeedbackCopy = {
  title: "Feedback",
  note: "Every message people and their agents send from the app.",
  open: "Open",
  handled: "Handled",
  nothingOpen: "Nothing is open. What people send from the app shows here.",
  nothingHandled: "Nothing is marked as handled yet.",
  reply: "Reply",
  mark: "Mark as handled",
  reopen: "Reopen",
  marked: "Marked as handled",
  undo: "Undo",
  showMore: "Show more",
  showLess: "Show less",
  seeAll: "See all",
  gone: "This feedback was deleted with its account. Reload the page to see the current list.",
  subject: "Your AirDesign feedback",
} as const

const places = { home: "Home", editor: "the editor" } as const

type Sent = {
  readonly from: "person" | "agent"
  readonly page: "home" | "editor" | null
  readonly version: string
}

export function adminFeedbackSource({ from, page, version }: Sent): string {
  const sent = from === "agent" ? "Sent by their agent" : page === null ? "Sent" : `Sent from ${places[page]}`
  const short = /^[0-9a-f]{40}$/.test(version) ? version.slice(0, 7) : version
  return `${sent}, version ${short}`
}

export function adminHandledBy(handled: { readonly at: string; readonly by: string }): string {
  return `Handled by ${adminWho(handled.by)}, ${adminWhen(handled.at)}`
}

export function adminShownOf(shown: number, total: number): string {
  return `Showing the newest ${shown} of ${total}.`
}

export function adminFailedFrom(name: string): string {
  return `Unable to change the feedback from ${name}. Check your connection.`
}

export function adminReplyTo(name: string): string {
  return `Reply to ${name}`
}

export function adminMarkFrom(name: string): string {
  return `${adminFeedbackCopy.mark}, feedback from ${name}`
}

export function adminReopenFrom(name: string): string {
  return `${adminFeedbackCopy.reopen}, feedback from ${name}`
}

export function adminQuoteIntro(at: string): string {
  return `On ${adminDay(at)} you wrote:`
}
