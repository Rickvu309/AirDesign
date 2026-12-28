import { expect, it } from "vitest"
import { plainName } from "./plain-name"

it.each([
  ["Drop F 0", "Drop"],
  ["Tomato bed A", "Tomato bed"],
  ["Loaf 12", "Loaf"],
  ["Name left", "Name"],
  ["Plant list", "Plant list"],
  ["Lá thư", "Lá thư"],
  ["E-mail", "E-mail"],
  ["iPhone", "iPhone"],
  ["Q4 in 3D", "Q4 in 3D"],
  ["  Sunday  ", "Sunday"],
  ["A/B test", "A/B test"],
  ["24/7 support", "24/7 support"],
  ["macOS window", "macOS window"],
  ["mp3 player", "mp3 player"],
  ["Sign-up form", "Sign-up form"],
  ["YouTube", "YouTube"],
  ["Photo frame", "Photo frame"],
  ["card_2", "Card"],
  ["hero-card", "Hero card"],
  ["HeroTitle", "Hero title"],
  ["Card2", "Card"],
  ["Card bg", "Card"],
  ["Card 2 bg", "Card"],
  ["Drop F 0 clip", "Drop"],
  ["btnDone", "Done"],
  ["plantList", "Plant list"],
  ["row-3", "Row"],
  ["cta-button-bg", "Button"],
])("reads %s as %s", (name, plain) => {
  expect(plainName(name)).toBe(plain)
})

it.each([undefined, "", "A", "7", "g1", "Text wrap", "Btn", "icons/arrow"])("says no name for %s", (name) => {
  expect(plainName(name)).toBeUndefined()
})
