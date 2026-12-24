export const christmasPlace = "airdesign.christmas"

export type Christmas = "on" | "off" | "over"

export const christmasEnds = (): number => new Date(2027, 0, 2).getTime()

export function christmasAt(now: number, kept: string | null, automated: boolean): Christmas {
  if (now >= christmasEnds() || (automated && kept === null)) return "over"
  return kept === "off" ? "off" : "on"
}
