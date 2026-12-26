import { type Choice, choicesIn, doubted, isVietnamese, isWeak, plainText } from "./agree.ts"
import { best, lineScore, plain } from "./choose.ts"
import type { Cut } from "./faces.ts"
import type { Bitmap } from "./kinds.ts"
import { apartIn, type Shown, shownIn } from "./letters.ts"
import type { Text } from "./texts.ts"

const clearly = 0.7
const badly = 0.6

export type Heard = {
  readonly sure: readonly Text[]
  readonly given: ReadonlySet<string>
  readonly agreed: ReadonlySet<string>
  readonly unsure: readonly Text[]
}

function winnerOf(shown: Shown, texts: readonly string[], cuts: readonly Cut[]): string | undefined {
  const usual = cuts.filter(({ weight }) => plain.includes(weight))
  const rough = texts.map((text) => ({ text, own: best({ at: 0, text, shown }, usual, true) }))
  const [first] = rough.toSorted((a, b) => lineScore(a.own) - lineScore(b.own))
  const cut = first?.own?.cut
  if (cut === undefined || lineScore(first!.own) > badly) return undefined
  const looks = texts.map((text) => ({ text, look: best({ at: 0, text, shown }, [cut]) }))
  return looks.find(({ look, text }) => {
    if (look === null) return false
    return looks.every(({ look: other, text: rival }) => {
      if (rival === text || other === null) return true
      const [own, theirs] = apartIn(shown, look, other)
      return own < clearly * theirs
    })
  })?.text
}

type Verdict = { readonly text: string; readonly given: boolean } | undefined

function verdictOn(
  own: Text,
  choices: readonly Choice[],
  decide: (texts: readonly string[]) => string | undefined,
): Verdict {
  const same = choices.find((choice) => choice.same)
  if (same !== undefined) {
    const rivals = choices.filter(({ text, same }) => !same && plainText(text) === plainText(own.text))
    if (rivals.length === 0) return { text: same.text, given: true }
    const text = decide([same.text, ...rivals.map(({ text }) => text)])
    return text === undefined ? undefined : { text, given: true }
  }
  const weak = isWeak(own)
  const open = choices.filter(({ near }) => near === "marks" || (near === "letters" && weak))
  const text = decide([own.text, ...(open.length > 0 ? open : choices.slice(0, 1)).map(({ text }) => text)])
  if (text === undefined) return undefined
  if (text === own.text) return { text, given: false }
  return open.length > 0 ? { text, given: true } : undefined
}

export function heard(picture: Bitmap, read: readonly Text[], cuts: readonly Cut[], said: readonly string[]): Heard {
  const inVietnamese = isVietnamese([...said, ...read.map(({ text }) => text)])
  const choicesFor = choicesIn(said)
  const [sure, unsure, given, agreed] = [[] as Text[], [] as Text[], new Set<string>(), new Set<string>()]
  for (const own of read) {
    const choices = choicesFor(own.text)
    const shown = choices.length > 0 && own.ink.even ? shownIn(picture, own.ink) : null
    const verdict =
      shown === null
        ? { text: own.text, given: false }
        : verdictOn(own, choices, (texts) => winnerOf(shown, texts, cuts))
    if (verdict === undefined || (!verdict.given && doubted(own, inVietnamese))) unsure.push(own)
    else {
      sure.push({ ...own, text: verdict.text })
      if (verdict.given) given.add(verdict.text)
      if (choices.some(({ same, text }) => same && text === verdict.text)) agreed.add(verdict.text)
    }
  }
  return { sure, given, agreed, unsure }
}
