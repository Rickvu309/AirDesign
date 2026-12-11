import { Patterns } from "./patterns.js"
import { digitValue, graphemeCount, needsPlaceholder } from "./placeholder-words.js"

export type Secrets = {
  readonly words: ReadonlySet<string>
  readonly numbers: ReadonlySet<string>
  readonly runs: Patterns
  readonly phrases: Patterns
}

const lookAlikes = new Map(
  [..."АAВBСCЕEНHІIЈJКKМMОOРPЅSТTХXУYаaсcеeһhіiјjоoрpѕsхxуyԁdԛqԝwΑAΒBΕEΖZΗHΙIΚKΜMΝNΟOΡPΤTΥYΧXοoνvρpτtυuχxϲc"]
    .map((char, at, all) => (at % 2 === 0 ? ([char, all[at + 1]!] as const) : undefined))
    .filter((pair) => pair !== undefined),
)
const invisible = /[\p{Cf}\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u3164\uffa0]/gu

const anyDigit = /^\p{Nd}$/u

export function plainText(chars: string): string {
  return [...chars.normalize("NFKC").replace(invisible, "")]
    .map((char) => (anyDigit.test(char) ? String(digitValue(char)) : (lookAlikes.get(char) ?? char)))
    .join("")
}

const partsOf = (word: string): readonly string[] => word.split(/(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u)

const wordPattern = /[\p{L}\p{M}]+/gu
const numberPattern = /\p{Nd}+(?:[.,]\p{Nd}+)*/gu
const contactShape = "(?:@|:\\/\\/|www\\.|\\p{L}\\.\\p{L}{2,})"
const contactPattern = new RegExp(`(?<!\\S)\\S*${contactShape}\\S*`, "gu")
const contactMark = new RegExp(contactShape, "u")
const runPatterns = [/\p{Script=Katakana}{3,}/gu, /\p{Script=Han}{3,}/gu]
const anyRun = /\p{Script=Katakana}{3}|\p{Script=Han}{3}/u

const digitsIn = (token: string): number => token.replace(/\D/gu, "").length

function wordsIn(chars: string): readonly string[] {
  return chars.match(wordPattern) ?? []
}

export function secretsOf(given: readonly string[], reported: readonly string[], common: ReadonlySet<string>): Secrets {
  const steps = secretsSteps(given, reported, common)
  for (;;) {
    const step = steps.next()
    if (step.done === true) return step.value
  }
}

export function* secretsSteps(
  given: readonly string[],
  reported: readonly string[],
  common: ReadonlySet<string>,
): Generator<void, Secrets> {
  const telling = (word: string): boolean => [...word].length >= 3 && !common.has(word.toLowerCase())
  const words = new Set<string>()
  const numbers = new Set<string>()
  const runs = new Patterns()
  for (const each of given) {
    yield
    const chars = plainText(each)
    for (const word of wordsIn(chars))
      for (const part of new Set([word, ...partsOf(word)])) if (telling(part)) words.add(part.toLowerCase())
    for (const token of chars.match(numberPattern) ?? []) if (digitsIn(token) >= 2) numbers.add(token)
    for (const token of chars.match(contactPattern) ?? [])
      for (const word of wordsIn(token)) if ([...word].length >= 4) words.add(word.toLowerCase())
    for (const pattern of runPatterns) for (const run of chars.match(pattern) ?? []) runs.add(run)
  }
  const phrases = new Patterns()
  for (const phrase of reported) {
    const plain = plainText(phrase).trim().toLowerCase()
    if (graphemeCount(plain) >= 3) phrases.add(plain)
  }
  return { words, numbers, runs, phrases }
}

export function leaks(given: string, secrets: Secrets): boolean {
  const candidate = plainText(given)
  const lower = candidate.toLowerCase()
  if (wordsIn(candidate).some((word) => secrets.words.has(word.toLowerCase()))) return true
  if ((candidate.match(numberPattern) ?? []).some((token) => secrets.numbers.has(token))) return true
  if (secrets.runs.size > 0 && anyRun.test(candidate) && secrets.runs.contains(candidate)) return true
  if (contactMark.test(candidate)) return true
  return secrets.phrases.contains(lower)
}

const numberMask = (chars: string): string =>
  (chars.match(numberPattern) ?? []).map((token) => token.replace(/\p{Nd}/gu, "9")).join(" ")

function shapedLike(source: string, candidate: string): boolean {
  if (!needsPlaceholder(source)) return candidate === source
  const length = graphemeCount(candidate)
  if (length < 1 || length > graphemeCount(source) || candidate.trim() === "") return false
  return numberMask(candidate) === numberMask(source)
}

export function fitsPart(source: string, candidate: string, secrets: Secrets): boolean {
  return !candidate.includes("\n") && shapedLike(source, candidate) && !leaks(candidate, secrets)
}

export function fitsName(candidate: string, secrets: Secrets, longest: number): boolean {
  const trimmed = candidate.trim()
  return (
    trimmed !== "" && !candidate.includes("\n") && graphemeCount(candidate) <= longest && !leaks(candidate, secrets)
  )
}
