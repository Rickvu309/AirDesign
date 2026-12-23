import { mostAddedCents, noteLength } from "@airdesign/catalog"

export const creditPresets = [500, 1000, 2500, 5000] as const

export function readCents(text: string): number | undefined {
  const match = /^\s*\$?\s*([0-9]{1,6})(?:\.([0-9]{0,2}))?\s*$/.exec(text)
  if (match === null) return undefined
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
  return cents >= 1 && cents <= mostAddedCents ? cents : undefined
}

export function centsField(cents: number): string {
  return (cents / 100).toFixed(2)
}

export function creditNote(text: string): string | undefined {
  const note = text.trim()
  return note === "" || note.length > noteLength ? undefined : note
}
