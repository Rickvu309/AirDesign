import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { test as base, type BrowserContext, type Page } from "@playwright/test"
import { deckStateFixture, type DeckState } from "../browser/deck-state"

type Kit = { readonly capture: (label: string) => Promise<string> }
type Journey = (kit: Kit) => Promise<void>
type Helper = {
  readonly journeyKit: (given: {
    run: string
    name: string
    page: Page
    context: BrowserContext
  }) => Promise<{ kit: Kit; out: string; runJourney: (journey: Journey) => Promise<void> }>
  readonly journeyFile: (name: string) => string
  readonly recordJourney: (run: string, name: string, passed: boolean, out: string) => void
}

const run = process.env.VERIFY_AIRDESIGN_RUN ?? ""
const helperFile = join(process.cwd(), ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")

const test = base.extend<{ deckState: DeckState }>({ deckState: deckStateFixture })

test.use({ baseURL: process.env.VERIFY_AIRDESIGN_ORIGIN })

async function drive(name: string, page: Page, context: BrowserContext): Promise<void> {
  const { journeyKit, journeyFile, recordJourney } = (await import(pathToFileURL(helperFile).href)) as Helper
  const { kit, out, runJourney } = await journeyKit({ run, name, page, context })
  const { default: journey } = (await import(pathToFileURL(journeyFile(name)).href)) as {
    default: Journey
  }
  try {
    await runJourney(journey)
    recordJourney(run, name, true, out)
  } catch (error) {
    await kit.capture("failure").catch(() => undefined)
    recordJourney(run, name, false, out)
    throw error
  }
}

const slowJourneys = new Map([
  ["calendar-undo", "Two calendar undo and redo cycles and a PDF export"],
  ["aira-resume", "Three interrupted builds, each resumed and checked row by row"],
  ["present-cubes", "Waits for the cubes to move in full five times, drawn without a graphics card"],
  ["first-show", "Plays the show from the name to the open file, drawn without a graphics card"],
  ["chat-deck-view", "Waits out the view's real 2, 4 and 8 second retry backoff"],
])

test.describe.serial("journeys that play recorded Aira streams, one at a time", () => {
  for (const name of [
    "aira-panel",
    "aira-attachments",
    "aira-chat-context",
    "aira-repair-check",
    "aira-resume",
    "aira-run-views",
    "aira-unplanned-check",
    "execute-agent",
    "calendar-undo",
    "first-show",
  ]) {
    test(name, async ({ page, context }) => {
      test.slow(slowJourneys.has(name), slowJourneys.get(name))
      await drive(name, page, context)
    })
  }
})

test.describe("feedback on a device set to dark", () => {
  test.use({ colorScheme: "dark" })
  test("send-feedback", async ({ page, context }) => {
    await drive("send-feedback", page, context)
  })
})

for (const name of [
  "deck-list-trash",
  "connected-agents",
  "consulting-mcp",
  "deck-view",
  "mobile-deck-view",
  "chat-deck-view",
  "path-paint",
  "path-seams",
  "usage-page",
  "account-name",
  "slide-size",
  "new-page",
  "block-round-trip",
  "sign-in-mail",
  "sign-in-pages",
  "landing-pages",
  "outside-hosts",
  "chart-by-hand",
  "tabs-offline",
  "present-cubes",
  "present-guest",
  "hostile-content",
]) {
  test(name, async ({ page, context }) => {
    test.slow(slowJourneys.has(name), slowJourneys.get(name))
    await drive(name, page, context)
  })
}
