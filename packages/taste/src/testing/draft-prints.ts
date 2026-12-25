import { drawStudio, readStudio, studioPrints } from "../families/figures/index.js"

const blank =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

type Print = ReturnType<typeof studioPrints.printed>

function draftOf(key: string): Print {
  const { labels, lit, measures, pins, low, high } = drawStudio(
    readStudio(JSON.parse(key) as Readonly<Record<string, unknown>>),
    "drag",
  )
  return { labels, lit, measures, pins, low, high, asset: blank }
}

export function layOutFromDrafts(): void {
  const drafts = new Map<string, Print>()
  studioPrints.awayFrom(() => ({
    held: (key) => {
      const print = drafts.get(key) ?? draftOf(key)
      drafts.set(key, print)
      return print
    },
    hold: () => {},
    away: () => false,
  }))
}

export function layOutFromPrints(): void {
  studioPrints.awayFrom(() => undefined)
}
