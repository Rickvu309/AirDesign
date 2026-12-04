import { graphemeCount, hasWords } from "./placeholder-words.js"

export type Secrets = {
  readonly words: ReadonlySet<string>
  readonly numbers: ReadonlySet<string>
  readonly runs: readonly string[]
  readonly phrases: readonly string[]
}

const commonWords = new Set(
  `
about above access account action actual added after again agenda align annual answer apply approach appendix
april areas asset assets audience august average back background balance based before being below benefits
best better beyond board brand budget build building business buyer buyers capital case cases cash change
changes channel channels choice clear client clients close closing coming company compare competition
competitors complete conclusion contact content context control core cost costs could country cover create
current customer customers cycle daily data date deal deals december decision deep deliver delivery demand
design details develop direct done down drive driven during early earnings easy economics edge efficiency
engine enterprise equity every example expand expansion expected experience faster february features final
finance financial financials findings first focus follow forecast forward founders free friday from full
fund funding future gain goals going good gross grow growth have health help here high highlights hiring
history impact improve income increase industry information insights into introduction invest investment
investors issues january july june just keep labs last launch lead leaders leadership learn less level
life lift line long look loss made main make making management march margin margins market markets marketing
material may means measure meeting members method metrics milestones mission model models monday month
monthly months more most move much need needs network next notes november number numbers october offer
office often only open operating operations opportunity options order other ours outcomes over overview
owner partner partners people performance phase pilot pipeline plan plans platform point points policy
positive price prices pricing priorities problem process product products profit program progress project
projects proposal quality quarter quarterly questions quick rate rates reach ready recap recommendation
recurring regional region regions related release report research results retention return revenue review
risks roadmap sales saturday scale scope second sector segment segments september series service services
share should showing since size slide slides solution some source speed spend spring stage start status
step steps still story strategy strong study summary sunday supply support system systems table talent
target targets team teams test than thank thanks that their them then there these they thing think third
this those thursday through time timeline today tools total traction trend trends tuesday under unit units
until update upside usage users using value values vendor version very view vision volume wednesday week
weekly weeks well what when where which while whole will winter with work world year yearly years your
arrow body box burn button caption card cell chart circle column columns divider footer frame group header
heading icon image label layer layers line logo photo picture quote rectangle runway section shape subtitle
tagline text title
`
    .split(/\s+/)
    .filter((word) => word !== ""),
)

const wordPattern = /[\p{L}\p{M}]+/gu
const numberPattern = /\p{Nd}+(?:[.,]\p{Nd}+)*/gu
const contactShape = "(?:@|:\\/\\/|www\\.|\\p{L}\\.\\p{L}{2,})"
const contactPattern = new RegExp(`\\S*${contactShape}\\S*`, "gu")
const contactMark = new RegExp(contactShape, "u")
const runPatterns = [/\p{Script=Katakana}{3,}/gu, /\p{Script=Han}{3,}/gu]

const digitsIn = (token: string): number => token.replace(/\D/gu, "").length

const isUpper = (char: string): boolean => char !== char.toLowerCase()

function wordsIn(chars: string): readonly string[] {
  return chars.match(wordPattern) ?? []
}

function telling(word: string): boolean {
  if ([...word].length < 4 || commonWords.has(word.toLowerCase())) return false
  return [...word].some(isUpper)
}

export function secretsOf(sources: readonly string[], reported: readonly string[]): Secrets {
  const words = new Set<string>()
  const numbers = new Set<string>()
  const runs = new Set<string>()
  for (const chars of sources) {
    for (const word of wordsIn(chars)) if (telling(word)) words.add(word.toLowerCase())
    for (const token of chars.match(numberPattern) ?? []) if (digitsIn(token) >= 2) numbers.add(token)
    for (const token of chars.match(contactPattern) ?? [])
      for (const word of wordsIn(token)) if ([...word].length >= 4) words.add(word.toLowerCase())
    for (const pattern of runPatterns) for (const run of chars.match(pattern) ?? []) runs.add(run)
  }
  const phrases = reported.map((phrase) => phrase.trim().toLowerCase()).filter((phrase) => graphemeCount(phrase) >= 3)
  return { words, numbers, runs: [...runs], phrases }
}

export function leaks(candidate: string, secrets: Secrets): boolean {
  const lower = candidate.toLowerCase()
  if (wordsIn(candidate).some((word) => secrets.words.has(word.toLowerCase()))) return true
  if ((candidate.match(numberPattern) ?? []).some((token) => secrets.numbers.has(token))) return true
  if (secrets.runs.some((run) => candidate.includes(run))) return true
  if (contactMark.test(candidate)) return true
  return secrets.phrases.some((phrase) => lower.includes(phrase))
}

const numberMask = (chars: string): string =>
  (chars.match(numberPattern) ?? []).map((token) => token.replace(/\p{Nd}/gu, "9")).join(" ")

export function fitsPart(source: string, candidate: string, secrets: Secrets): boolean {
  if (candidate.includes("\n") || leaks(candidate, secrets)) return false
  if (!hasWords(source)) return candidate === source
  const length = graphemeCount(candidate)
  if (length < 1 || length > graphemeCount(source) || candidate.trim() === "") return false
  return numberMask(candidate) === numberMask(source)
}

export function fitsName(candidate: string, secrets: Secrets, longest: number): boolean {
  const trimmed = candidate.trim()
  return (
    trimmed !== "" && !candidate.includes("\n") && graphemeCount(candidate) <= longest && !leaks(candidate, secrets)
  )
}
