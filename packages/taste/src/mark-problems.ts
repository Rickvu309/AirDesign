import { type Doom, type NodeId, type Write, propOf } from "@airdesign/doom"

import { around, excerpt } from "./excerpt.js"

export type MarkCode = "em-dash" | "middle-dot"

export type MarkProblem = {
  readonly node: NodeId
  readonly code: MarkCode
  readonly count: number
  readonly words: string
  readonly to: string
}

const space = "[ \\t\\u00a0]"
const lead = `(?:(?<!${space})${space}+)?`
const long = "[\\u2014\\u2015\\u2e3a\\u2e3b\\ufe58]"
const dot = "[\\u00b7\\u2027\\u2219\\u22c5]"
const dashes = `${space}*${long}${space}*|${space}[\\u2012\\u2013]${space}|${space}--${space}`
const dots = `${space}+${dot}${space}*|${space}*${dot}${space}+|(?<=\\S)${space}*\\u2022${space}*`
const patterns = {
  "em-dash": {
    at: new RegExp(dashes, "uy"),
    after: new RegExp(`${lead}${long}${space}*|${space}[\\u2012\\u2013]${space}|${space}--${space}`, "gu"),
  },
  "middle-dot": {
    at: new RegExp(dots, "uy"),
    after: new RegExp(
      `(?<!${space})${space}+${dot}${space}*|${lead}${dot}${space}+|(?<=\\S)${space}*\\u2022${space}*`,
      "gu",
    ),
  },
} as const
const lone = /^[\s\u2012-\u2015\u2e3a\u2e3b\ufe58-]+$/u
const digit = /\p{N}$/u
const startsWithDigit = /^\p{N}/u
const figureBefore = /\p{N}\S*$/u
const figureAfter = /^\S*\p{N}/u
const spacedEnDash = /^\s[\u2012\u2013]\s$/u

function marksOf(chars: string, code: MarkCode): readonly RegExpExecArray[] {
  const { at, after } = patterns[code]
  const found: RegExpExecArray[] = []
  for (let from = 0; from < chars.length;) {
    at.lastIndex = from
    after.lastIndex = from + 1
    const next = at.exec(chars) ?? after.exec(chars)
    if (next === null) break
    found.push(next)
    from = next.index + next[0].length
  }
  return found
}

export const marksIn = (chars: string, code: MarkCode): number => marksOf(chars, code).length

function rewritten(words: string, code: MarkCode): string {
  if (code === "em-dash" && lone.test(words)) return "n/a"
  let written = ""
  let from = 0
  for (const { index: at, 0: mark } of marksOf(words, code)) {
    const before = words.slice(0, at)
    const after = words.slice(at + mark.length)
    written += words.slice(from, at)
    from = at + mark.length
    if (code === "em-dash" && digit.test(before) && startsWithDigit.test(after)) written += " to "
    else if (code === "em-dash" && spacedEnDash.test(mark) && figureBefore.test(before) && figureAfter.test(after))
      written += " to "
    else written += before === "" ? "" : after === "" ? "" : ", "
  }
  return written + words.slice(from)
}

function problemsIn(node: NodeId, chars: string, before: string | undefined): readonly MarkProblem[] {
  return (["em-dash", "middle-dot"] as const).flatMap((code) => {
    const found = marksOf(chars, code)
    if (found.length === 0 || found.length <= (before === undefined ? 0 : marksIn(before, code))) return []
    const { index: at, 0: mark } = found[0]!
    const { start, end } = excerpt(chars, at, mark.length)
    const words = chars.slice(start, end).trim()
    const said = mark.length > around ? ` ${mark.trim()} ` : mark
    const quoted = `${chars.slice(start, at)}${said}${chars.slice(at + mark.length, end)}`.trim()
    return [{ node, code, count: found.length, words: quoted, to: rewritten(words, code) }]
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
