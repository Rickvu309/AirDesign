import { iconNames } from "./icon-names.js"
import { aws } from "./icon-packs/aws.js"
import { azure } from "./icon-packs/azure.js"
import { gcp } from "./icon-packs/gcp.js"
import { k8s } from "./icon-packs/k8s.js"
import { tech } from "./icon-packs/tech.js"

export type PackIcon = { readonly name: string; readonly label: string; readonly words: readonly string[] }

export const iconPacks = ["aws", "gcp", "azure", "k8s", "tech", "lucide"] as const
export type IconPack = (typeof iconPacks)[number]

const packHints: Readonly<Record<string, IconPack>> = {
  aws: "aws",
  amazon: "aws",
  gcp: "gcp",
  google: "gcp",
  azure: "azure",
  microsoft: "azure",
  k8s: "k8s",
  kubernetes: "k8s",
  lucide: "lucide",
}

type Entry = {
  readonly icon: PackIcon
  readonly pack: IconPack
  readonly order: number
  readonly slug: string
  readonly phrases: readonly string[]
  readonly tokens: readonly string[]
}

const tokensOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

let built: { readonly entries: readonly Entry[]; readonly names: ReadonlySet<string> } | undefined

function index() {
  if (built !== undefined) return built
  const icons: readonly PackIcon[] = [
    ...aws,
    ...gcp,
    ...azure,
    ...k8s,
    ...tech,
    ...iconNames.map((name) => ({ name: `lucide/${name}`, label: name.replaceAll("-", " "), words: [] })),
  ]
  const entries = icons.map((icon, order) => {
    const [pack, slug] = icon.name.split("/") as [IconPack, string]
    const phrases = [slug.replaceAll("-", " "), icon.label.toLowerCase(), ...icon.words]
    return { icon, pack, order, slug, phrases, tokens: [...new Set(phrases.flatMap(tokensOf))] }
  })
  built = { entries, names: new Set(icons.map(({ name }) => name)) }
  return built
}

export const isIconName = (name: string): boolean => index().names.has(name)

function distance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_, at) => at)
  for (let row = 1; row <= left.length; row += 1) {
    const next = [row]
    for (let column = 1; column <= right.length; column += 1)
      next[column] = Math.min(
        previous[column]! + 1,
        next[column - 1]! + 1,
        previous[column - 1]! + (left[row - 1] === right[column - 1] ? 0 : 1),
      )
    previous = next
  }
  return previous[right.length]!
}

const near = (word: string, token: string) =>
  word.length >= 4 && Math.abs(word.length - token.length) <= 2 && distance(word, token) <= (word.length >= 7 ? 2 : 1)

const namedBySlug = (entry: Entry, words: readonly string[]) =>
  entry.slug.split("-").some((token) => words.some((word) => token.startsWith(word) || near(word, token)))

function rank(entry: Entry, phrase: string, words: readonly string[], loose: boolean): number | undefined {
  const { slug, phrases, tokens } = entry
  if (slug === phrase.replaceAll(" ", "-")) return 0
  if (entry.icon.words.includes(phrase)) return 1
  if (phrases[1] === phrase) return 2
  if (words.every((word) => tokens.includes(word))) return 3
  if (words.every((word) => tokens.some((token) => token.startsWith(word)))) return 4
  if (words.every((word) => phrases.some((text) => text.includes(word)))) return 5
  if (loose && words.every((word) => tokens.some((token) => near(word, token)))) return 6
  return undefined
}

function asked(query: string, pack?: IconPack) {
  const text = query.toLowerCase().trim().replace(/\s+/g, " ")
  const slash = text.indexOf("/")
  const named = slash > 0 ? (packHints[text.slice(0, slash)] ?? undefined) : undefined
  const rest = slash > 0 ? text.slice(slash + 1).replaceAll("-", " ") : text
  const words = tokensOf(rest)
  const hinted = words.length > 1 ? words.find((word) => packHints[word] !== undefined) : undefined
  const kept = hinted === undefined ? words : words.filter((word) => word !== hinted)
  return { pack: pack ?? named ?? (hinted === undefined ? undefined : packHints[hinted]), words: kept }
}

export function findIcons(query: string, pack?: IconPack, most = 20): readonly PackIcon[] {
  const { pack: within, words } = asked(query, pack)
  if (words.length === 0) return []
  const phrase = words.join(" ")
  const ranked: { readonly entry: Entry; readonly score: number; readonly named: number }[] = []
  const entries = index().entries.filter((entry) => within === undefined || entry.pack === within)
  for (const loose of [false, true]) {
    for (const entry of entries) {
      const score = rank(entry, phrase, words, loose)
      if (score !== undefined) ranked.push({ entry, score, named: namedBySlug(entry, words) ? 0 : 1 })
    }
    if (ranked.length > 0) break
  }
  ranked.sort(
    (left, right) => left.score - right.score || left.named - right.named || left.entry.order - right.entry.order,
  )
  return ranked.slice(0, most).map(({ entry }) => entry.icon)
}

export const iconsIn = (pack: IconPack, most = Infinity): readonly PackIcon[] =>
  index()
    .entries.filter((entry) => entry.pack === pack)
    .slice(0, most)
    .map(({ icon }) => icon)

export function closestIcons(name: string, most = 3): readonly string[] {
  const slash = name.indexOf("/")
  const asked = slash < 0 ? "lucide" : name.slice(0, slash)
  const slug = name.slice(slash + 1)
  const pack = asked === "lucide" || !(iconPacks as readonly string[]).includes(asked) ? undefined : (asked as IconPack)
  const found = findIcons(slug.replaceAll("-", " "), pack, most).map(({ name: each }) => each)
  if (found.length >= most) return found
  const nearest = index()
    .entries.filter((entry) => (pack === undefined || entry.pack === pack) && !found.includes(entry.icon.name))
    .map((entry) => ({ name: entry.icon.name, apart: distance(slug, entry.slug), order: entry.order }))
    .sort((left, right) => left.apart - right.apart || left.order - right.order)
  return [...found, ...nearest.slice(0, most - found.length).map((entry) => entry.name)]
}
