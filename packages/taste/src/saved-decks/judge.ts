import * as doom from "@airdesign/doom"

const joiningWords = new Set(["of", "by", "from", "the", "with", "checked", "to", "and"])
const missingWords = new Set(["n/a", "tbd", "?", "0", "\u2012", "\u2013", "\u2014", "\u2015"])
const between = /[\s\u00b7\u2027\u2219\u22c5,:;.()]+/u
const wordsOf = (chars: string) =>
  chars
    .replace(/\s\u00b7\s0\s\S+$/u, "")
    .replace(/\s[\u2012-\u2015]\s/gu, " ")
    .split(between)
    .filter((word) => word !== "" && !joiningWords.has(word.toLowerCase()))
    .map((word) => (missingWords.has(word.toLowerCase()) ? "\u2205" : word.charAt(0).toLowerCase() + word.slice(1)))
    .sort()
    .join(" ")
const sameWords = (one: string, other: string) => wordsOf(one) === wordsOf(other)

import {
  type Drawn,
  canon,
  charsOf,
  layersOf,
  matched,
  plain,
  propsOf,
  short,
  shownWords,
  unpunctuated,
} from "./saved-decks.js"

export const kinds = {
  "refused rebuild": "today's code refuses the props the block was saved with, so a person cannot change it",
  "old words kept": "a changed prop leaves the old words on the slide",
  "other words changed": "a changed prop changes words it does not feed",
  "fill changed": "a changed prop changes the fill of a layer it does not feed",
  "off style": "a value bound to a variable does not take the new style's value",
  "switch made worse":
    "a style switch gives a value that is neither the one shown before nor the one the new style draws",
} as const
export type Kind = keyof typeof kinds

const finding = (kind: Kind, text: string) => `${kind}: ${text}`

function leaves(value: unknown, at: string, out: Map<string, string>): Map<string, string> {
  const into = (key: string | number) => (at === "" ? String(key) : `${at}.${String(key)}`)
  if (Array.isArray(value) && value.length > 0) value.forEach((each, index) => leaves(each, into(index), out))
  else if (typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length > 0)
    for (const [key, each] of Object.entries(value)) leaves(each, into(key), out)
  else out.set(at, canon(value))
  return out
}

function fieldValue(node: unknown, field: string): unknown {
  let at = node
  for (const key of field.split(".")) {
    if (typeof at !== "object" || at === null || !Object.hasOwn(at, key)) return undefined
    at = (at as Readonly<Record<string, unknown>>)[key]
  }
  return at
}

const underBinding = (leaf: string, bound: Readonly<Record<string, string>>) =>
  Object.keys(bound).some((field) => leaf === field || leaf.startsWith(`${field}.`))

const changedLeaves = (before: Drawn, after: Drawn, node: doom.Node) => {
  const was = before.fold.nodes.get(node.id)
  const bound = doom.propOf(node, "bound") ?? {}
  const now = leaves(propsOf(after.fold, node), "", new Map())
  const then = was === undefined ? new Map<string, string>() : leaves(propsOf(before.fold, was), "", new Map())
  return [...new Set([...now.keys(), ...then.keys()])]
    .sort()
    .filter((leaf) => then.get(leaf) !== now.get(leaf) && !underBinding(leaf, bound))
    .map((leaf) => ({ leaf, value: now.get(leaf) ?? "unset", had: then.get(leaf) ?? "unset" }))
}

export function switchFindings(
  before: Drawn,
  after: Drawn,
  fresh: () => Drawn | undefined,
  variables: doom.Variables,
): readonly string[] {
  const layers = layersOf(after).map((layer) => ({ ...layer, changed: changedLeaves(before, after, layer.node) }))
  const drawnFresh = layers.some(({ changed }) => changed.length > 0) ? fresh() : undefined
  const freshOf = drawnFresh === undefined ? new Map<doom.NodeId, doom.Node>() : matched(after, drawnFresh)
  return layers.flatMap(({ path, node, changed }) => {
    const bound = doom.propOf(node, "bound") ?? {}
    const follows = Object.entries(bound).flatMap(([field, name]) => {
      const found = fieldValue(node, field)
      const wanted = doom.boundValue(variables, name, field)
      return wanted === undefined || canon(found) === canon(wanted)
        ? []
        : [finding("off style", `${path} ${field} follows ${name}, expected ${short(wanted)}, found ${short(found)}`)]
    })
    const drew = freshOf.get(node.id)
    if (drew === undefined || drawnFresh === undefined) return follows
    const freshBound = doom.propOf(drew, "bound") ?? {}
    const dropped = Object.entries(doom.propOf(before.fold.nodes.get(node.id), "bound") ?? {}).flatMap(
      ([field, name]) =>
        bound[field] === undefined && freshBound[field] !== undefined
          ? [
              finding(
                "off style",
                `${path} ${field} no longer follows ${name}, expected it to follow ${freshBound[field]}`,
              ),
            ]
          : [],
    )
    const drawn = leaves(propsOf(drawnFresh.fold, drew), "", new Map())
    const worse = changed.flatMap(({ leaf, value, had }) => {
      const wanted = drawn.get(leaf) ?? "unset"
      return leaf.startsWith("bound.") || wanted === value
        ? []
        : [`${leaf} is ${short(value)}, before ${short(had)}, the new style draws ${short(wanted)}`]
    })
    const made = worse.length === 0 ? [] : [finding("switch made worse", `${path} ${worse.join("; ")}`)]
    return [...follows, ...dropped, ...made]
  })
}

const same = (one: string, other: string) => one === other || sameWords(one, other)

function without(words: readonly string[], gone: readonly string[]): readonly string[] {
  const left = [...words]
  for (const each of gone) {
    const at = left.findIndex((shown) => same(shown, each))
    if (at !== -1) left.splice(at, 1)
  }
  return left
}

export type Change = {
  readonly before: Drawn
  readonly after: Drawn
  readonly todayBefore: Drawn
  readonly todayAfter: Drawn
  readonly fed: doom.NodeId
  readonly words: string
}

export function changeFindings({ before, after, todayBefore, todayAfter, fed, words }: Change): readonly string[] {
  const wanted = unpunctuated(words)
  const texts = (drawn: Drawn) =>
    layersOf(drawn).flatMap(({ path, node }) => {
      const chars = charsOf(node)
      return chars === undefined ? [] : [{ path, id: node.id, words: plain(chars) }]
    })
  const shownAfter = texts(after)
  const carrying = new Set(shownAfter.filter((each) => each.words.includes(wanted)).map(({ id }) => id))
  const fedPath = layersOf(after).find(({ node }) => node.id === fed)?.path ?? "the fed layer"
  const kept =
    carrying.size > 0
      ? []
      : [
          finding(
            "old words kept",
            `${fedPath} shows ${short(plain(charsOf(after.fold.nodes.get(fed)) ?? ""))}, expected ${canon(wanted)}`,
          ),
        ]
  const todayGone = without(shownWords(todayBefore), shownWords(todayAfter))
  const todayNew = without(shownWords(todayAfter), shownWords(todayBefore))
  const others = (drawn: readonly { readonly id: doom.NodeId; readonly words: string }[]) =>
    drawn.filter(({ id }) => id !== fed && !carrying.has(id)).map(({ words: shown }) => shown)
  const shownBefore = others(texts(before))
  const shownNow = others(shownAfter)
  const lost = without(without(shownBefore, shownNow), todayGone)
  const gained = without(without(shownNow, shownBefore), todayNew)
  const reworded =
    lost.length === 0 && gained.length === 0
      ? []
      : [finding("other words changed", `lost ${short(lost)}, gained ${short(gained)}`)]
  const wasAt = matched(before, todayBefore)
  const nowAt = matched(after, todayAfter)
  const filled = layersOf(after).flatMap(({ path, node }) => {
    const was = before.fold.nodes.get(node.id)
    if (was === undefined) return []
    const now = canon(doom.propOf(node, "fills"))
    const then = canon(doom.propOf(was, "fills"))
    if (now === then) return []
    const todayWas = canon(doom.propOf(wasAt.get(was.id), "fills"))
    const todayNow = canon(doom.propOf(nowAt.get(node.id), "fills"))
    return todayWas !== todayNow && todayNow === now
      ? []
      : [finding("fill changed", `${path} was ${short(then)}, now ${short(now)}`)]
  })
  return [...kept, ...reworded, ...filled]
}
