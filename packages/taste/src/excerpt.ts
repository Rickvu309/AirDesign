export const around = 40

const insideCharacter = /[\p{M}\udc00-\udfff]/u
const longestCharacter = 32

function whole(chars: string, at: number, step: 1 | -1): number {
  let edge = at
  while (
    edge > 0 &&
    edge < chars.length &&
    Math.abs(edge - at) < longestCharacter &&
    insideCharacter.test(chars[edge]!)
  )
    edge += step
  return edge
}

function lineAt(chars: string, at: number): { readonly start: number; readonly end: number } {
  const start = chars.lastIndexOf("\n", at - 1) + 1
  const end = chars.indexOf("\n", at)
  return { start, end: end === -1 ? chars.length : end }
}

export function excerpt(chars: string, at: number, length: number): { readonly start: number; readonly end: number } {
  const line = lineAt(chars, at)
  const from = Math.max(line.start, at - around)
  const to = Math.min(line.end, at + length + around)
  const start = from === line.start ? from : chars.indexOf(" ", from) + 1 || from
  const last = to === line.end ? to : chars.lastIndexOf(" ", to)
  return { start: whole(chars, Math.min(start, at), -1), end: whole(chars, Math.max(last, at + length), 1) }
}
