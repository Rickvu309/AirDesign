import { graphemes } from "./graphemes.js"

const latinWords = `
a an to by of in on we go up new key map set top our one way aim fit plan goal team idea step
view next core data time focus value scale share trend brand model stage point field growth
market impact series metric detail launch region result people partner product segment outcome
insight process pricing channel summary context strategy audience platform category momentum
evidence approach solution priority baseline milestone framework direction operation objective
potential portfolio highlight benchmark structure initiative comparison efficiency investment
foundation experience commitment capability discussion projection performance opportunity development
perspective proposition measurement integration achievement methodology competition organization
presentation relationship infrastructure implementation recommendation transformation differentiation
`
  .split(/\s+/)
  .filter((word) => word !== "")

const byLength = new Map<number, string[]>()
for (const word of latinWords) byLength.set(word.length, [...(byLength.get(word.length) ?? []), word])
const longest = Math.max(...byLength.keys())

const pools = {
  han: [..."見本資料計画報告項目説明内容成果目標方針市場顧客事業製品価値"],
  hiragana: [..."あいうえおかきくけこさしすせそたちつてとなにぬねの"],
  katakana: [..."アイウエオカキクケコサシスセソタチツテトナニヌネノ"],
  hangul: [..."가나다라마바사아자차카타파하거너더러머버서어저처"],
} as const

type Script = keyof typeof pools | "latin"
type Kind = Script | "digit" | "other"

const letter = /^\p{L}/u
const digit = /^\p{Nd}/u
const scripts: readonly (readonly [Script, RegExp])[] = [
  ["han", /^\p{Script=Han}/u],
  ["hiragana", /^\p{Script=Hiragana}/u],
  ["katakana", /^\p{Script=Katakana}/u],
  ["hangul", /^\p{Script=Hangul}/u],
]

function kindOf(grapheme: string): Kind {
  if (digit.test(grapheme)) return "digit"
  if (!letter.test(grapheme)) return "other"
  return scripts.find(([, pattern]) => pattern.test(grapheme))?.[0] ?? "latin"
}

export function seedOf(key: string): number {
  let hash = 2166136261
  for (let at = 0; at < key.length; at += 1) hash = Math.imul(hash ^ key.charCodeAt(at), 16777619) >>> 0
  return hash
}

function wordOf(length: number, pick: number, avoid: string): string {
  const exact = byLength.get(Math.min(length, longest)) ?? []
  const choices = exact.filter((word) => word !== avoid)
  const chosen = choices[pick % choices.length] ?? exact[0] ?? "a"
  if (length <= longest) return chosen
  return (chosen + "s".repeat(length)).slice(0, length)
}

const isUpper = (grapheme: string): boolean => grapheme !== grapheme.toLowerCase()

function cased(word: string, like: readonly string[]): string {
  if (like.length > 1 && like.every(isUpper)) return word.toUpperCase()
  return isUpper(like[0] ?? "") ? word.charAt(0).toUpperCase() + word.slice(1) : word
}

function digitFor(grapheme: string, shift: number, leading: boolean): string {
  const value = Number(grapheme.normalize("NFKC"))
  const code = grapheme.codePointAt(0) ?? 48
  let next = (value + shift) % 10
  if (leading && next === 0 && value !== 0) next = (value % 9) + 1
  return String.fromCodePoint(code - value + next)
}

type Run = { readonly kind: Kind; readonly graphemes: string[] }

function runsOf(chars: string): readonly Run[] {
  const runs: Run[] = []
  for (const { segment } of graphemes(chars)) {
    const kind = kindOf(segment)
    const last = runs.at(-1)
    if (last !== undefined && last.kind === kind && kind !== "other") last.graphemes.push(segment)
    else runs.push({ kind, graphemes: [segment] })
  }
  return runs
}

export function placeholderWords(chars: string, key: string): string {
  const seed = seedOf(key)
  const shift = (seed % 9) + 1
  let picked = seed
  return runsOf(chars)
    .map((run) => {
      picked = (picked * 31 + 7) >>> 0
      if (run.kind === "other") return run.graphemes.join("")
      if (run.kind === "digit") return run.graphemes.map((each, at) => digitFor(each, shift, at === 0)).join("")
      if (run.kind === "latin") {
        const source = run.graphemes.join("").toLowerCase()
        return cased(wordOf(run.graphemes.length, picked, source), run.graphemes)
      }
      const pool = pools[run.kind]
      return run.graphemes.map((_, at) => pool[(picked + at) % pool.length]).join("")
    })
    .join("")
}

export function shortened(chars: string, share: number): string {
  const all = [...graphemes(chars)].map(({ segment }) => segment)
  const kept = all.slice(0, Math.max(1, Math.floor(all.length * share))).join("")
  const trimmed = kept.trimEnd()
  return trimmed === "" ? (all[0] ?? "") : trimmed
}

export const graphemeCount = (chars: string): number => [...graphemes(chars)].length

export const hasWords = (chars: string): boolean => /[\p{L}\p{Nd}]/u.test(chars)
