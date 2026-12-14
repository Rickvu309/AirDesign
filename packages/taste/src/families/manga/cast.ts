import { counts } from "../../tree/index.js"
import { hairInks, hairStyles } from "./hair.js"
import { eyeStyles } from "./head.js"

type Fields = Readonly<Record<string, unknown>>

const lookDefault = { build: "teen", hair: "bob", eyes: "round", outfit: "school", hairInk: "black" } as const

const told = ["build", "hair", "outfit", "hairInk"] as const

const filled = (look: Fields) => ({
  ...lookDefault,
  ...(look.build === "elderly" ? { outfit: "home" } : {}),
  ...look,
})

function alikeLooks(a: Fields, b: Fields): readonly string[] {
  const [one, two] = [filled(a), filled(b)]
  return told.every((key) => one[key] === two[key]) ? told : []
}

const { start, spread, wrap } = counts({ start: 7, spread: 31, wrap: 1_000_003 })

function seed(name: string): number {
  let hash = start
  for (const letter of name.trim().toLowerCase()) hash = (hash * spread + (letter.codePointAt(0) ?? 0)) % wrap
  return hash
}

const inks = hairInks.filter((ink) => ink !== "white")

function castLook(name: string, taken: readonly Fields[] = []): Readonly<Record<string, string>> {
  const origin = seed(name)
  const count = hairStyles.length * inks.length
  let first: Readonly<Record<string, string>> | undefined
  for (let step = 0; step < count; step += 1) {
    const at = (origin + step) % count
    const look = {
      hair: hairStyles[at % hairStyles.length]!,
      hairInk: inks[Math.floor(at / hairStyles.length) % inks.length]!,
      eyes: eyeStyles[origin % eyeStyles.length]!,
    }
    first ??= look
    if (taken.every((other) => alikeLooks(look, other).length === 0)) return look
  }
  return first!
}

export const characterCast = { look: lookDefault, fresh: castLook, alike: alikeLooks }
