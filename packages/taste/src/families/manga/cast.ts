import { counts } from "../../tree/index.js"
import { castFaces } from "./face.js"
import { hairInks, hairStyles } from "./hair.js"
import { eyeStyles } from "./head.js"

type Fields = Readonly<Record<string, unknown>>

const lookDefault = {
  build: "teen",
  hair: "bob",
  eyes: "round",
  outfit: "school",
  hairInk: "black",
  face: "plain",
} as const

const told = ["build", "hair", "outfit", "hairInk", "face"] as const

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
  const hairCount = hairStyles.length * inks.length
  const count = hairCount * castFaces.length
  let first: Readonly<Record<string, string>> | undefined
  let faceFree: Readonly<Record<string, string>> | undefined
  for (let step = 0; step < count; step += 1) {
    const at = (origin + step) % count
    const hairAt = at % hairCount
    const look = {
      hair: hairStyles[hairAt % hairStyles.length]!,
      hairInk: inks[Math.floor(hairAt / hairStyles.length) % inks.length]!,
      eyes: eyeStyles[origin % eyeStyles.length]!,
      face: castFaces[Math.floor(at / hairCount) % castFaces.length]!,
    }
    first ??= look
    const others = taken.map((other) => filled(other))
    const apart = others.every((other) => alikeLooks(look, other).length === 0)
    const hairFree = others.every((other) => other.hair !== look.hair)
    const openFace = taken.every(
      (other) => (typeof other.face === "string" ? other.face : lookDefault.face) !== look.face,
    )
    if (openFace && hairFree && apart) return look
    if (openFace && apart) faceFree ??= look
  }
  return faceFree ?? first!
}

const faceOf = (look: Fields) => String(filled(look).face)

export const characterCast = { look: lookDefault, fresh: castLook, alike: alikeLooks, faceOf }
