export type Stressed = { readonly plain: string; readonly stressed: readonly boolean[] }
export type Run = { readonly end: number; readonly stressed: boolean }

const marked = /\*\*(?=\S)(.+?)\*\*/gsu
const blank = (char: string) => /\s/u.test(char)

export function stressOf(text: string): Stressed {
  const pieces: { readonly words: string; readonly on: boolean }[] = []
  let from = 0
  for (const found of text.matchAll(marked)) {
    pieces.push({ words: text.slice(from, found.index), on: false }, { words: found[1]!, on: true })
    from = found.index + found[0].length
  }
  pieces.push({ words: text.slice(from), on: false })
  return {
    plain: pieces.map(({ words }) => words).join(""),
    stressed: pieces.flatMap(({ words, on }) => Array.from(words, () => on)),
  }
}

export function stressRuns(chars: string, { plain, stressed }: Stressed): readonly Run[] {
  const inked = [...plain].flatMap((char, at) => (blank(char) ? [] : [stressed[at] === true]))
  const letters = [...chars]
  let seen = 0
  const own = letters.map((char) => (blank(char) ? undefined : (inked[seen++] ?? false)))
  const filled = own.map(
    (on, at) =>
      on ??
      ((own.slice(0, at).findLast((each) => each !== undefined) ?? false) &&
        (own.slice(at + 1).find((each) => each !== undefined) ?? false)),
  )
  const runs: Run[] = []
  let end = 0
  for (const [at, char] of letters.entries()) {
    end += char.length
    const last = runs.at(-1)
    if (last !== undefined && last.stressed === filled[at]) runs[runs.length - 1] = { end, stressed: last.stressed }
    else runs.push({ end, stressed: filled[at]! })
  }
  return runs.length === 0 ? [{ end: 0, stressed: false }] : runs
}
