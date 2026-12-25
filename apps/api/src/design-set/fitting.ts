export type Named = { readonly name: string; readonly words: string; readonly taken?: number }

const kindWords = new Set([
  ..."a an and at by for from in of on or the to with".split(" "),
  ..."pattern patterns texture textures icon icons illustration illustrations drawing shape shapes".split(" "),
  ..."background seamless style design vector render object".split(" "),
])

const alike: readonly (readonly string[])[] = [
  ["dot", "circle", "polka", "spot"],
  ["stripe", "line", "diagonal"],
  ["check", "gingham", "plaid", "grid", "square", "checkerboard", "tartan"],
  ["wave", "wavy", "curve", "ripple"],
  ["sunburst", "burst", "ray", "starburst"],
  ["zigzag", "chevron", "zig"],
  ["floral", "flower", "botanical", "blossom"],
  ["leaf", "leave", "foliage", "plant", "botanical"],
  ["blob", "organic", "amoeba"],
  ["badge", "seal", "sticker"],
  ["sparkle", "star", "twinkle"],
  ["frame", "border"],
  ["divider", "separator", "rule"],
  ["ornament", "flourish", "decoration", "decorative", "swirl", "scroll"],
  ["underline", "swoosh", "squiggle"],
  ["laptop", "computer", "desktop", "notebook"],
  ["phone", "mobile", "smartphone", "telephone"],
  ["team", "teamwork", "group", "colleague", "people", "crowd", "employee"],
  ["person", "man", "woman", "people", "human", "user"],
  ["money", "cash", "finance", "coin", "dollar"],
  ["bag", "shopping", "shop", "store", "retail"],
  ["cup", "coffee", "mug", "tea"],
  ["growth", "chart", "graph", "analytic"],
  ["launch", "rocket", "startup"],
  ["idea", "bulb", "lightbulb", "brainstorm"],
  ["security", "shield", "lock", "protection", "safe"],
  ["delivery", "package", "parcel", "shipping", "box"],
  ["win", "winner", "trophy", "medal", "award", "success"],
  ["house", "home"],
  ["car", "automobile", "vehicle"],
  ["celebration", "party", "confetti", "celebrate"],
  ["gift", "present"],
  ["cloth", "fabric", "linen", "textile", "canva", "cotton", "wool"],
  ["grain", "grainy", "rough", "noise", "speckled"],
  ["crumpled", "creased", "wrinkled", "folded"],
  ["grunge", "scratched", "worn", "dirty", "weathered", "rusty"],
  ["retro", "vintage", "seventies", "seventy"],
  ["deco", "geometric", "fan", "scallop"],
  ["80", "memphi", "eighty", "eighties", "confetti"],
  ["asian", "japanese", "japan", "chinese", "oriental"],
  ["stone", "rock", "granite", "slate"],
]

const stemOf = (word: string) =>
  word.length > 4 && word.endsWith("ing")
    ? word.slice(0, -3)
    : word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
      ? word.slice(0, -1)
      : word

const stemsOf = (text: string): readonly string[] => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(stemOf)

const near = new Map<string, Set<string>>()
for (const group of alike)
  for (const word of group)
    near.set(word, new Set([...(near.get(word) ?? []), ...group.filter((each) => each !== word)]))

const worth = { name: 1, words: 0.85, nearName: 0.6, nearWords: 0.45, start: 0.5 } as const
const leastPrefix = 4
const least = 0.4

type Said = { readonly name: ReadonlySet<string>; readonly words: ReadonlySet<string>; readonly length: number }
const said = new WeakMap<Named, Said>()

function saidBy(item: Named): Said {
  const before = said.get(item)
  if (before !== undefined) return before
  const name = stemsOf(item.name)
  const now = { name: new Set(name), words: new Set(stemsOf(item.words)), length: name.length }
  said.set(item, now)
  return now
}

function worthOf({ name, words }: Said, word: string): number {
  if (name.has(word)) return worth.name
  if (words.has(word)) return worth.words
  const others = [...(near.get(word) ?? [])]
  if (others.some((each) => name.has(each))) return worth.nearName
  const starts = (each: string) => word.length >= leastPrefix && each.startsWith(word)
  if ([...name].some(starts)) return worth.start
  return others.some((each) => words.has(each)) ? worth.nearWords : 0
}

export type Fitted<Item> = { readonly item: Item; readonly fit: number }

export function fitting<Item extends Named>(items: readonly Item[], query: string): readonly Fitted<Item>[] {
  const all = stemsOf(query)
  const telling = all.filter((word) => !kindWords.has(word) && !kindWords.has(`${word}s`))
  const asked = telling.length > 0 ? telling : all
  if (asked.length === 0) return []
  return items
    .map((item) => {
      const each = saidBy(item)
      const fit = asked.reduce((sum, word) => sum + worthOf(each, word), 0) / asked.length
      return { item, fit, length: each.length }
    })
    .filter(({ fit }) => fit >= least)
    .toSorted(
      (left, right) =>
        right.fit - left.fit || (right.item.taken ?? 0) - (left.item.taken ?? 0) || left.length - right.length,
    )
    .map(({ item, fit }) => ({ item, fit }))
}
