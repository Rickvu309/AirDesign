import type { Run } from "@airdesign/catalog"
import { airaCopy } from "@/copy/aira-copy"

export function isLongRun(run: Run | undefined): boolean {
  return run !== undefined && run.rows.length >= 5
}

export function canAskToNotify(): boolean {
  return typeof Notification !== "undefined" && Notification.permission === "default"
}

export function askToNotify(): void {
  if (canAskToNotify()) void Notification.requestPermission().catch(() => undefined)
}

export function notifyFinished(): void {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return
  try {
    new Notification(airaCopy.finished)
  } catch {
    return
  }
}
