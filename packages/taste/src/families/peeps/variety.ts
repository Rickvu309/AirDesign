import { peepChoices } from "./draw.js"

const poses = [
  "stand-easing",
  "stand-crossed-arms",
  "stand-blazer",
  "stand-walking",
  "sit-mid",
  "stand-pointing-finger",
  "sit-hands-back",
  "stand-resting",
  "sit-crossed-legs",
  "stand-dancer",
  "bust-tee",
  "sit-bike",
] as const
const hairs = [
  "short",
  "afro",
  "bun",
  "long",
  "bangs",
  "cornrows",
  "mohawk",
  "dreads",
  "beanie",
  "hijab",
  "wavy",
  "flat-top",
  "bantu-knots",
  "twists",
  "bald",
] as const
const faces = [
  "smile",
  "calm",
  "cheeky",
  "awe",
  "concerned",
  "serious",
  "cute",
  "blank",
  "tired",
  "driven",
  "suspicious",
  "solemn",
  "explaining",
  "contempt",
  "fear",
] as const
const clothes = ["coral", "teal", "navy", "gold"] as const
const skins = ["warm", "deep", "light", "tan", "brown"] as const
const hairInks = ["brown", "black", "blonde", "auburn", "gray"] as const

const pools = { pose: poses, hair: hairs, face: faces, clothes, skin: skins, hairInk: hairInks }
const varied = ["pose", "hair", "face", "clothes", "skin", "hairInk"] as const
type Field = (typeof varied)[number]

export type PeepTaken = { readonly [K in Field]: readonly string[] }

const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)!}`

function canonical(field: Field, value: string) {
  if (field !== "pose" && field !== "hair" && field !== "face") return value
  return peepChoices().alias[field][value] ?? value
}

function pick(pool: readonly string[], index: number, used: ReadonlySet<string>) {
  const start = index % pool.length
  for (let step = 0; step < pool.length; step += 1) {
    const candidate = pool[(start + step) % pool.length]!
    if (!used.has(candidate)) return candidate
  }
  return pool[start]!
}

export function assignPeep(index: number, asked: Readonly<Record<string, unknown>>, taken: PeepTaken) {
  const props: Record<string, unknown> = { ...asked }
  const filled: string[] = []
  for (const field of varied) {
    if (Object.hasOwn(asked, field)) continue
    const used = new Set(taken[field].map((value) => canonical(field, value)))
    const choice = pick(pools[field], index, used)
    props[field] = choice
    filled.push(`${field} ${choice}`)
  }
  return { props, note: filled.length === 0 ? undefined : `This peep draws ${listed(filled)}.` }
}
