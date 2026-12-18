import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"

export function isMonoFont(fold: doom.Doom, font: string): boolean {
  const { theme, size, values } = doom.deckOf(fold)
  return doom.familyOf(font) === variablesOf(theme, size, values)["font.mono"]
}
