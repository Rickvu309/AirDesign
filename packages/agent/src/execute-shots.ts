import { shotsPerCall } from "./budget.js"
import type { DeckHost } from "./deck-host.js"
import type { Plan } from "./execute-plan.js"

export async function screenshots(plan: Plan, host: DeckHost) {
  const images: string[] = []
  const shown: string[] = []
  const notes: string[] = []
  if (plan.shots.length === 0) return { images, shown, notes }
  const now = await host.open(plan.opened.deck)
  if (!now.ok || host.screenshots === undefined)
    return { images, shown, notes: ["No screenshots: the deck could not be painted."] }
  const wanted = plan.shots.slice(0, shotsPerCall)
  const shots = await host.screenshots(now.deck, now.fold, wanted)
  if (shots === "no painter")
    return {
      images,
      shown,
      status: "no-painter",
      notes: [
        "No screenshots: screenshots come from an AirDesign tab with this deck open, and none is open. Use get for measured boxes and problems, or ask the person to open the deck.",
      ],
    }
  const waiting: string[] = []
  for (const slide of wanted) {
    const shot = shots.get(slide)
    if (typeof shot === "string") {
      images.push(shot)
      shown.push(slide)
    } else if (shot === undefined) waiting.push(slide)
    else notes.push(`A font could not load for ${slide}, so it has no screenshot.`)
  }
  if (waiting.length > 0)
    notes.push(
      `No screenshot of ${waiting.join(", ")} yet: the open AirDesign tab did not paint it in time. Use get for measured boxes and problems.`,
    )
  if (plan.shots.length > wanted.length)
    notes.push(
      `Screenshots of the first ${String(shotsPerCall)} slides asked for only. Ask for the rest in another call.`,
    )
  return { images, shown, notes, rev: now.rev }
}
