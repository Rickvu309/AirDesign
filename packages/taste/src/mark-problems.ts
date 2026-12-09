import { type Doom, type NodeId, type Write, propOf } from "@airdesign/doom"

export type MarkCode = "em-dash" | "middle-dot"

export type MarkProblem = {
  readonly node: NodeId
  readonly code: MarkCode
  readonly count: number
  readonly words: string
  readonly to: string
}

const space = "[ \\t\\u00a0]"
const dashes = new RegExp(
  `${space}*[\\u2014\\u2015\\u2e3a\\u2e3b\\ufe58]${space}*|${space}[\\u2012\\u2013]${space}|${space}--${space}`,
  "gu",
)
const dots = new RegExp(
  `${space}+[\\u00b7\\u2027\\u2219\\u22c5]${space}*|${space}*[\\u00b7\\u2027\\u2219\\u22c5]${space}+|(?<=\\S)${space}*\\u2022${space}*`,
  "gu",
)
const lone = /^[\s\u2012-\u2015\u2e3a\u2e3b\ufe58-]+$/u
const digit = /\p{N}$/u
const startsWithDigit = /^\p{N}/u
const figureBefore = /\p{N}\S*$/u
const figureAfter = /^\S*\p{N}/u
const spacedEnDash = /^\s[\u2012\u2013]\s$/u
const around = 40

const marksOf = (chars: string, code: MarkCode) => [...chars.matchAll(code === "em-dash" ? dashes : dots)]

export const marksIn = (chars: string, code: MarkCode): number => marksOf(chars, code).length

function lineAt(chars: string, at: number): { readonly start: number; readonly end: number } {
  const start = chars.lastIndexOf("\n", at - 1) + 1
  const end = chars.indexOf("\n", at)
  return { start, end: end === -1 ? chars.length : end }
}

function excerpt(chars: string, at: number, length: number): { readonly start: number; readonly end: number } {
  const line = lineAt(chars, at)
  const from = Math.max(line.start, at - around)
  const to = Math.min(line.end, at + length + around)
  const start = from === line.start ? from : chars.indexOf(" ", from) + 1 || from
  const last = to === line.end ? to : chars.lastIndexOf(" ", to)
  return { start: Math.min(start, at), end: Math.max(last, at + length) }
}

function rewritten(words: string, code: MarkCode): string {
  if (code === "em-dash" && lone.test(words)) return "n/a"
  const pattern = code === "em-dash" ? dashes : dots
  return words.replace(pattern, (mark, at: number, all: string) => {
    const before = all.slice(0, at)
    const after = all.slice(at + mark.length)
    if (code === "em-dash" && digit.test(before) && startsWithDigit.test(after)) return " to "
    if (code === "em-dash" && spacedEnDash.test(mark) && figureBefore.test(before) && figureAfter.test(after))
      return " to "
    return before === "" ? "" : after === "" ? "" : ", "
  })
}

function problemsIn(node: NodeId, chars: string, before: string | undefined): readonly MarkProblem[] {
  return (["em-dash", "middle-dot"] as const).flatMap((code) => {
    const found = marksOf(chars, code)
    if (found.length === 0 || found.length <= (before === undefined ? 0 : marksIn(before, code))) return []
    const first = found[0]!
    const { start, end } = excerpt(chars, first.index, first[0].length)
    const words = chars.slice(start, end).trim()
    return [{ node, code, count: found.length, words, to: rewritten(words, code) }]
  })
}

export function markProblems(after: Doom, writes: readonly Write[], before?: Doom): readonly MarkProblem[] {
  const seen = new Set<NodeId>()
  return writes.flatMap((write) => {
    if (write.prop !== "text" || write.value === null || seen.has(write.node)) return []
    seen.add(write.node)
    const now = propOf(after.nodes.get(write.node), "text")
    if (now === undefined || propOf(after.nodes.get(write.node), "hidden") === true) return []
    const was = before === undefined ? undefined : (propOf(before.nodes.get(write.node), "text")?.chars ?? "")
    return problemsIn(write.node, now.chars, was)
  })
}
