import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"

import { onceIds } from "./once-ids.js"
import { hides, isOver } from "./split-hidden.js"
import { heldOf, thingsIn } from "./split-like.js"
import { heldAll } from "./split-match.js"
import { secretsText, secretsUnder, shownParts } from "./split-piece.js"
import { letterApart, misread } from "./split-says.js"
import type { Doubt, Swap } from "./split-swap.js"

type Reads = ReadonlyMap<string, string>
export type Check = {
  readonly away: readonly {
    readonly says: string
    readonly isRewritten: boolean
    readonly stays: boolean
    readonly isChanged: boolean
  }[]
  readonly leftOut: ReadonlySet<string>
  readonly now: readonly string[]
  readonly own: ReadonlySet<string>
  readonly reads: readonly [Reads, Reads]
}
type Said = {
  readonly id: doom.NodeId
  readonly name: string
  readonly text: string
  readonly says: string
  readonly words: readonly string[]
  readonly isPicture: boolean
  readonly shows: boolean
  readonly isHidden: boolean
}

const mostSecrets = 400
const [digits, signs] = [3, 3]
const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u

const inner = /[\p{L}\p{N}\p{Sc}](?:.*[\p{L}\p{N}\p{Sc}])?/u

const wordsOf = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll(/(\d[\d.,]*)\s*(\p{Sc}?)/gu, (all, amount: string, sign: string) => (sign ? sign + amount : all))
    .replaceAll(/(\p{Sc})\s+(?=\d)/gu, "$1")
    .replaceAll(/['’]s(?!\p{L})/gu, "")
    .split(/[\s/]+/u)
    .map((word) => (inner.exec(word)?.[0] ?? "").replace(/[.,]00$/u, ""))
    .filter((word) => word !== "")
const sayOf = (text: string) => wordsOf(text).join(" ")
const linesOf = (text: string) => text.split("\n").filter((line) => sayOf(line) !== "")

const tells = (word: string) =>
  word.includes("@") || (word.replaceAll(/\D/gu, "").length >= digits && !/^(19|20)\d\d$/u.test(word))
const isTelling = (part: string) => part.includes(" ") || tells(part) || (unspaced.test(part) && part.length >= signs)
const within = (part: string, whole: string) =>
  unspaced.test(part) ? whole.includes(part) : ` ${whole} `.includes(` ${part} `)

const partsOf = (secret: string) => [secret, ...secret.split(" ").filter((word) => word !== secret && tells(word))]

type Shot = { readonly said: readonly Said[]; readonly under: ReadonlySet<string> }

function shotOf(view: doom.Doom, slide: doom.NodeId, reads: Reads): Shot {
  const held = heldOf(view, doom.childrenOf(view, slide))
  const known = new Map(heldAll(held).map((each) => [each.key, each]))
  const things = thingsIn(held, 1)
  const [unseen, inUnseen] = [new Set<string>(), new Set<string>()]
  for (const { key, up } of things) {
    const { hidden, opacity } = known.get(key)!.props
    if (opacity === 0 || unseen.has(up)) inUnseen.add(key)
    if (hidden === true || inUnseen.has(key)) unseen.add(key)
  }
  const covers = things.flatMap((thing, at) =>
    !unseen.has(thing.key) && hides(known.get(thing.key)!) ? [{ thing, at }] : [],
  )
  const said = things.flatMap((thing, at) => {
    const isPicture = thing.sort !== "words"
    const text = isPicture ? (reads.get(thing.key) ?? reads.get(thing.name) ?? "") : thing.text
    if (sayOf(text) === "") return []
    const isHidden = unseen.has(thing.key)
    const shows = !isHidden && !covers.some((over) => over.at > at && isOver(over.thing, thing))
    return [
      {
        id: thing.key as doom.NodeId,
        name: thing.name,
        text,
        says: sayOf(text),
        words: wordsOf(text),
        isPicture,
        shows,
        isHidden,
      },
    ]
  })
  const under = things.flatMap(({ key, name }) => (inUnseen.has(key) ? [key, name] : []))
  return { said, under: new Set(under) }
}

type Alike = (some: string, part: string) => boolean
const holds = (part: string, words: readonly string[], isAlike: Alike) => {
  const size = part.split(" ").length
  if (words.length < size || !isTelling(part)) return false
  return words.some((_, at) => at + size <= words.length && isAlike(words.slice(at, at + size).join(" "), part))
}
const saysPart = (part: string, { says }: Said) => says === part || (isTelling(part) && within(part, says))
const nearPart = (part: string, { says, words, isPicture }: Said) =>
  holds(part, words, letterApart) || (isPicture && (misread(says, part) || holds(part, words, misread)))

type Look = {
  readonly before: readonly Said[]
  readonly after: readonly Said[]
  readonly past: readonly string[]
  readonly inside: ReadonlySet<doom.NodeId>
}

function leaksIn({ before, after, past, inside }: Look, { away, now, own, leftOut }: Check) {
  const taken = away.flatMap(({ says, isRewritten }) =>
    linesOf(says)
      .map(sayOf)
      .filter((line) => !isRewritten || isTelling(line)),
  )
  const [seen, shown] = [before.filter(({ shows }) => shows), after.filter(({ id, shows }) => shows && inside.has(id))]
  const hidden = before.filter(({ id, shows }) => !shows && inside.has(id) && !leftOut.has(id))
  const secrets = new Set([...taken, ...past, ...hidden.flatMap(({ text }) => linesOf(text).map(sayOf))])
  const saidBefore = new Map(seen.map(({ id, says }) => [id, says]))
  const alone = (part: string) => !seen.some((each) => saysPart(part, each))
  const isOnlyOne = (part: string) => alone(part) && !seen.some((each) => nearPart(part, each))
  const countOf = (texts: readonly string[], text: string) => texts.filter((each) => each === text).length
  const [gone, next] = [away.map(({ says }) => sayOf(says)), now.map(sayOf)]
  const isBack = (secret: string) => {
    if (isTelling(secret) && past.includes(secret)) return true
    const said = shown.filter(({ id, says }) => says === secret && !own.has(id))
    return gone.includes(secret) && said.length > countOf(next, secret) - countOf(gone, secret)
  }
  const found = new Set<Said>()
  for (const secret of secrets) {
    for (const part of partsOf(secret).filter(alone)) {
      const isNear = isOnlyOne(part) ? nearPart : () => false
      for (const each of shown) if (saysPart(part, each) || isNear(part, each)) found.add(each)
    }
    if (!alone(secret) && isBack(secret))
      for (const each of shown) if (each.says === secret && saidBefore.get(each.id) !== secret) found.add(each)
  }
  return { found: [...found], alone }
}

const inTree = (node: doom.TreeNode, isOut: (name: string) => boolean): doom.TreeNode => ({
  ...node,
  ...(isOut(node.name ?? "") ? { props: { ...node.props, hidden: true } } : {}),
  ...(node.children && { children: node.children.map((each) => inTree(each, isOut)) }),
})

export function checkedSwap(view: doom.Doom, frame: doom.Node, swap: Swap, check: Check): Swap {
  const slide = doom.slideOf(view, frame.id) ?? frame.id
  const { mint } = onceIds("check")
  const made = doom.intentWrites(view, [swap.intent], { mint, placement: placementRules, starts: startRules })
  if ("refused" in made) return swap
  const [{ said: before }, { said: after, under }] = [
    shotOf(view, slide, check.reads[0]),
    shotOf(made.after, slide, check.reads[1]),
  ]
  const inside = new Set([view, made.after].flatMap((each) => doom.descendantsOf(each, frame.id).map(({ id }) => id)))
  const { secrets, page, original } = shownParts(view, frame.id)
  const past = secrets === undefined ? [] : linesOf(doom.propOf(secrets, "text")!.chars)
  const { found, alone } = leaksIn({ before, after, past: past.map(sayOf), inside }, check)
  const old = found.filter(({ id }) => view.nodes.has(id))
  const fresh = new Map(found.flatMap(({ id, name, text }) => (view.nodes.has(id) ? [] : [[name, text] as const])))
  const props = new Map(swap.intent.props)
  for (const { id } of old) props.set(id, { ...props.get(id), hidden: true })
  const added = swap.intent.added.map((each) => ({
    ...each,
    pieces: each.pieces.map((piece) => inTree(piece, (name) => fresh.has(name))),
  }))
  const standing = new Set([
    ...found.map(({ says }) => says),
    ...after.flatMap(({ id, isHidden, text }) => (isHidden && id !== secrets?.id ? linesOf(text).map(sayOf) : [])),
  ])
  const left = check.away.flatMap(({ says, stays, isChanged }) =>
    stays ? [] : linesOf(says).filter((line) => !isChanged || isTelling(sayOf(line))),
  )
  const lines = new Map([...past, ...left].map((line) => [sayOf(line), line]))
  const kept = [...lines].flatMap(([says, line]) =>
    !standing.has(says) && (alone(says) || isTelling(says)) ? [line] : [],
  )
  const latest = kept.slice(-mostSecrets)
  const gone = [...swap.intent.gone]
  if (secrets !== undefined && latest.length === 0) gone.push(secrets.id)
  else if (secrets !== undefined) props.set(secrets.id, { text: secretsText(latest) })
  else if (latest.length > 0) {
    const after = (page ?? original)?.id ?? null
    const piece = secretsUnder(latest, doom.propOf(frame, "box")!.w)
    const beside = added.findIndex((each) => each.parent === frame.id && each.after === after)
    if (beside < 0) added.push({ parent: frame.id, after, pieces: [piece] })
    else added[beside] = { ...added[beside]!, pieces: [piece, ...added[beside]!.pieces] }
  }
  const told: Doubt[] = old.map(({ id, text }) => ({ id, reads: text }))
  return {
    ...swap,
    intent: { ...swap.intent, props, added, gone },
    added: swap.added.filter((name) => !fresh.has(name)),
    out: [...new Map([...swap.out, ...told].map((each) => [each.id, each])).values()].filter(
      ({ id }) => !under.has(id),
    ),
    away: new Map([...swap.away, ...fresh].filter(([name]) => !under.has(name))),
  }
}

export function outOf(before: doom.Doom, after: doom.Doom, { intent, out, away }: Swap): readonly Doubt[] {
  const made = doom.descendantsOf(after, intent.target).filter(({ id }) => !before.nodes.has(id))
  const back = made.flatMap((node) => {
    const reads = away.get(doom.propOf(node, "name") ?? "")
    return reads === undefined ? [] : [{ id: node.id, reads }]
  })
  return [...out, ...back]
}
