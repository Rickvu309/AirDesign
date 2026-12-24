import { type Doom, type NodeId, type Text, descendantsOf, propOf } from "@airdesign/doom"

import { around, excerpt } from "./excerpt.js"
import { startRules } from "./start-rules.js"

export type PlaceholderProblem = {
  readonly node: NodeId
  readonly code: "placeholder"
  readonly words: string
  readonly starter?: true
}

export function starterWords(doom: Doom, id: NodeId): string | undefined {
  const node = doom.nodes.get(id)
  const role = propOf(node, "role")
  if (role !== "title" && role !== "subtitle") return undefined
  const { chars } = startRules[role]
  return propOf(node, "text")?.chars === chars ? chars : undefined
}

type Key = { readonly at: number; readonly length: number }
type Found = { readonly at: number; readonly words: string; readonly key?: Key }

const unfinished = String.raw`to be (?:confirmed|added|decided|determined|updated|provided|completed|written|filled in|defined|agreed|announced|sourced|replaced|checked|verified)|insert\b|placeholder|TBD|TBC|fill in`
const unit = String.raw`[KMB]n?|bn`
const firstOfRun = String.raw`^(?<!^\s*?[\n\r\u2028\u2029])`
const lineEnd = String.raw`\s*(?:\.\s*)?$`

const keyword = new RegExp(String.raw`\b(?:${unfinished})\b`, "iu")
const yours = /\byour\b/iu
const here = /\bhere\b/giu
const quoted = /\s*["'\x60]/uy

function keyIn(inside: string): Key | undefined {
  const found = keyword.exec(inside)
  const plain = found === null ? undefined : { at: found.index, length: found[0].length }
  const your = yours.exec(inside)
  if (your === null || (plain !== undefined && plain.at < your.index)) return plain
  here.lastIndex = your.index + your[0].length
  return here.exec(inside) === null ? plain : { at: your.index, length: your[0].length }
}

function bracketed(chars: string): Found | undefined {
  let open = -1
  for (let at = 0; at < chars.length; at += 1) {
    const char = chars[at]
    if (char === "\n") open = -1
    else if (char === "]") {
      const key = open === -1 ? undefined : keyIn(chars.slice(open + 1, at))
      if (key !== undefined)
        return { at: open, words: chars.slice(open, at + 1), key: { at: open + 1 + key.at, length: key.length } }
      open = -1
    } else if (char === "[" && open === -1) {
      quoted.lastIndex = at + 1
      if (!quoted.test(chars)) open = at
    }
  }
  return undefined
}

const todoLeads = /[^\S\n]*TODO\b/uy
const todoEnds = /[^\S\n]*(?:[:)\]]|$)/muy
const commentMark = /\/\/|#|--|\/\*/u
const wordChar = /\w/u
const breaksInLine = /[\r\u2028\u2029]/gu
const ink = /\S/gu

function nextLead(line: string, from: number): number {
  ink.lastIndex = from
  const seen = ink.exec(line)
  if (seen === null) return line.length
  breaksInLine.lastIndex = seen.index
  const lead = breaksInLine.exec(line)
  return lead === null ? line.length : lead.index + 1
}

function todoIn(chars: string): Found | undefined {
  for (let start = 0; start <= chars.length;) {
    const newline = chars.indexOf("\n", start)
    const end = newline === -1 ? chars.length : newline
    const line = chars.slice(start, end)
    const mark = commentMark.exec(line)
    const blocked = mark === null ? end + 1 : start + mark.index + mark[0].length
    let lead: Found | undefined
    for (let at = 0; lead === undefined && (at < line.length || at === 0); at = nextLead(line, at)) {
      todoLeads.lastIndex = start + at
      const found = todoLeads.exec(chars)
      if (found !== null) lead = { at: start + at, words: found[0] }
      else if (at === line.length) break
    }
    let bare: Found | undefined
    for (let at = line.indexOf("TODO"); at !== -1 && start + at < blocked; at = line.indexOf("TODO", at + 1)) {
      if (at > 0 && wordChar.test(line[at - 1]!)) continue
      todoEnds.lastIndex = start + at + 4
      if (todoEnds.test(chars)) {
        bare = { at: start + at, words: "TODO" }
        break
      }
    }
    const first = lead !== undefined && (bare === undefined || lead.at <= bare.at) ? lead : bare
    if (first !== undefined && first.at < blocked) return first
    if (newline === -1) return undefined
    start = newline + 1
  }
  return undefined
}

const yourHere = new RegExp(
  String.raw`${firstOfRun}\s*(?:insert\s+|add\s+)?your\s+(?<after>)(?:[\p{L}-]+\s+){1,3}here${lineEnd}`,
  "dgimu",
)
const stateWord = /(?:is|are|was|were|will)\s/iuy
const wholeWord = /[\p{L}-]+\s+/uy

function statesAhead(chars: string, from: number, known: Map<number, boolean>): boolean {
  const walked: number[] = []
  let says = false
  for (let at = from; ;) {
    const seen = known.get(at)
    if (seen !== undefined) {
      says = seen
      break
    }
    walked.push(at)
    stateWord.lastIndex = at
    if (stateWord.test(chars)) {
      says = true
      break
    }
    wholeWord.lastIndex = at
    if (!wholeWord.test(chars)) break
    at = wholeWord.lastIndex
  }
  for (const at of walked) known.set(at, says)
  return says
}

function yourIn(chars: string): Found | undefined {
  const known = new Map<number, boolean>()
  yourHere.lastIndex = 0
  for (let found = yourHere.exec(chars); found !== null; found = yourHere.exec(chars)) {
    if (!statesAhead(chars, found.indices!.groups!.after![0], known)) return { at: found.index, words: found[0] }
    yourHere.lastIndex = found.index + 1
  }
  return undefined
}

const standIn =
  /^(?:\p{L}+ ){0,3}to be (?:agreed|confirmed|decided|defined|determined|set)\.?$|^not yet (?:known|assessed|researched|costed|defined|decided|set)\.?$|^(?:unassigned|(?:speaker|owner) unknown)\.?$/iu
const longestStandIn = 80

function standInLine(chars: string): Found | undefined {
  let at = 0
  for (const line of chars.split("\n")) {
    const said = line.trim().replace(/\s+/gu, " ")
    if (said.length <= longestStandIn && standIn.test(said)) return { at: at + line.indexOf(line.trim()), words: said }
    at += line.length + 1
  }
  return undefined
}

const first = (pattern: RegExp) => (chars: string) => {
  const found = pattern.exec(chars)
  return found === null ? undefined : { at: found.index, words: found[0] }
}

const placeholders: readonly ((chars: string) => Found | undefined)[] = [
  bracketed,
  todoIn,
  first(new RegExp(String.raw`${firstOfRun}\s*to-?do\s*:`, "imu")),
  yourIn,
  first(/\blorem\b/iu),
  first(
    new RegExp(
      String.raw`${firstOfRun}\s*(?:click to add (?:text|title|subtitle|notes)|add an? (?:title|subtitle|heading))${lineEnd}`,
      "imu",
    ),
  ),
  first(
    new RegExp(
      String.raw`${firstOfRun}\s*\[(?:quarter|year|month|date|period|company|client|customer|product|region|country|segment|category|metric|value|amount|number|figure|label|name|title|subtitle|heading|text)(?: name| \d)?\]\s*$`,
      "imu",
    ),
  ),
  standInLine,
  first(new RegExp(String.raw`${firstOfRun}\s*(?:sources?|notes?)\s*:\s*(?:\.{2,}|…|TBD|TBC|X+)${lineEnd}`, "imu")),
  first(
    new RegExp(
      String.raw`(?<![\p{L}\p{N}])(?:[$€£]\s?(?:[Xx]+[.,][Xx]+|X{2,}|X(?=\s?(?:${unit})\b))(?:\s?(?:${unit}))?|[Xx]+[.,][Xx]+\s?%|[Xx]{2,}\s?%)(?![\p{L}\p{N}])`,
      "u",
    ),
  ),
]

function shown(chars: string, { at, words, key }: Found): string {
  if (words.length <= 2 * around) return words
  const printed = words.trimStart()
  const { start, end } = excerpt(
    chars,
    key?.at ?? at + words.length - printed.length,
    key?.length ?? Math.min(around, printed.length),
  )
  return chars.slice(Math.max(start, at), Math.min(end, at + words.length)).trim()
}

function placeholderIn(chars: string): string | undefined {
  for (const each of placeholders) {
    const found = each(chars)
    if (found !== undefined) return shown(chars, found)
  }
  return undefined
}

export function* placeholderProblems(
  doom: Doom,
  slides: readonly NodeId[],
): Generator<Text, readonly PlaceholderProblem[], void> {
  const found: PlaceholderProblem[] = []
  for (const slide of slides)
    for (const node of descendantsOf(doom, slide)) {
      const text = propOf(node, "text")
      if (text === undefined || propOf(node, "hidden") === true) continue
      const starter = starterWords(doom, node.id)
      const words = starter ?? placeholderIn(text.chars)
      if (words !== undefined)
        found.push({ node: node.id, code: "placeholder", words, ...(starter === undefined ? {} : { starter: true }) })
      yield text
    }
  return found
}
