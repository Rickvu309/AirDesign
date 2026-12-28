import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"

import { onceIds } from "./once-ids.js"
import { hides, isOver } from "./split-hidden.js"
import { heldOf, thingsIn } from "./split-like.js"
import { heldAll } from "./split-match.js"
import { secretsText, secretsUnder, shownParts } from "./split-piece.js"
import { misread } from "./split-says.js"
import type { Doubt, Swap } from "./split-swap.js"

type Reads = ReadonlyMap<string, string>
export type Check = {
  readonly away: readonly string[]
  readonly now: readonly string[]
  readonly own: ReadonlySet<string>
  readonly reads: readonly [Reads, Reads]
}
type Said = {
  readonly id: doom.NodeId
  readonly name: string
  readonly text: string
  readonly says: string
  readonly isPicture: boolean
  readonly shows: boolean
}

const mostSecrets = 400
const [fewest, digits] = [3, 3]

const wordsOf = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .split(/\s+/u)
    .map((word) => word.replaceAll(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((word) => word !== "")
const sayOf = (text: string) => wordsOf(text).join(" ")
const linesOf = (text: string) => text.split("\n").filter((line) => sayOf(line) !== "")
const within = (part: string, whole: string) => ` ${whole} `.includes(` ${part} `)
const letters = (text: string) => text.replaceAll(/[^\p{L}\p{N}]/gu, "").length

const tells = (word: string) =>
  word.includes("@") || (word.replaceAll(/\D/gu, "").length >= digits && !/^(19|20)\d\d$/u.test(word))

const partsOf = (secret: string) => [secret, ...secret.split(" ").filter((word) => word !== secret && tells(word))]

function saidIn(view: doom.Doom, slide: doom.NodeId, reads: Reads): Said[] {
  const held = heldOf(view, doom.childrenOf(view, slide))
  const known = new Map(heldAll(held).map((each) => [each.key, each]))
  const things = thingsIn(held, 1)
  const unseen = new Set<string>()
  for (const { key, up } of things) {
    const { hidden, opacity } = known.get(key)!.props
    if (hidden === true || opacity === 0 || unseen.has(up)) unseen.add(key)
  }
  const covers = things.flatMap((thing, at) =>
    !unseen.has(thing.key) && hides(known.get(thing.key)!) ? [{ thing, at }] : [],
  )
  return things.flatMap((thing, at) => {
    const isPicture = thing.sort !== "words"
    const text = isPicture ? (reads.get(thing.key) ?? reads.get(thing.name) ?? "") : thing.text
    if (sayOf(text) === "") return []
    const shows = !unseen.has(thing.key) && !covers.some((over) => over.at > at && isOver(over.thing, thing))
    return [{ id: thing.key as doom.NodeId, name: thing.name, text, says: sayOf(text), isPicture, shows }]
  })
}

const showsPart = (part: string, { says, isPicture }: Said) =>
  letters(part) < fewest ? says === part : within(part, says) || (isPicture && misread(says, part))

function leaksIn(before: readonly Said[], after: readonly Said[], { away, now, own }: Check, inside: Set<doom.NodeId>) {
  const secrets = new Set([
    ...away.flatMap(linesOf).map(sayOf),
    ...before.flatMap(({ shows, text }) => (shows ? [] : linesOf(text).map(sayOf))),
  ])
  const [seen, shown] = [before.filter(({ shows }) => shows), after.filter(({ shows }) => shows)]
  const alone = (part: string) => !seen.some((each) => showsPart(part, each))
  const found = new Set<Said>()
  for (const part of new Set([...secrets].flatMap(partsOf)))
    if (alone(part)) for (const each of shown) if (inside.has(each.id) && showsPart(part, each)) found.add(each)
  const countOf = (texts: readonly string[], text: string) => texts.filter((each) => each === text).length
  const [gone, next] = [away.map(sayOf), now.map(sayOf)]
  const saidBefore = new Map(seen.map(({ id, says }) => [id, says]))
  for (const secret of new Set(gone)) {
    if (alone(secret)) continue
    const said = shown.filter(({ id, says }) => says === secret && inside.has(id) && !own.has(id))
    if (said.length <= countOf(next, secret) - countOf(gone, secret)) continue
    for (const each of said) if (saidBefore.get(each.id) !== secret) found.add(each)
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
  const [before, after] = [saidIn(view, slide, check.reads[0]), saidIn(made.after, slide, check.reads[1])]
  const inside = new Set(doom.descendantsOf(made.after, frame.id).map(({ id }) => id))
  const { found, alone } = leaksIn(before, after, check, inside)
  const old = found.filter(({ id }) => view.nodes.has(id))
  const fresh = new Map(found.flatMap(({ id, name, text }) => (view.nodes.has(id) ? [] : [[name, text] as const])))
  const props = new Map(swap.intent.props)
  for (const { id } of old) props.set(id, { ...props.get(id), hidden: true })
  const added = swap.intent.added.map((each) => ({
    ...each,
    pieces: each.pieces.map((piece) => inTree(piece, (name) => fresh.has(name))),
  }))
  const { secrets, page, original } = shownParts(view, frame.id)
  const [next, standing] = [
    new Set(check.now.flatMap(linesOf).map(sayOf)),
    new Set(after.flatMap(({ id, shows, text }) => (shows || id === secrets?.id ? [] : linesOf(text).map(sayOf)))),
  ]
  const past = secrets === undefined ? [] : linesOf(doom.propOf(secrets, "text")!.chars)
  const lines = new Map([...past, ...check.away.flatMap(linesOf)].map((line) => [sayOf(line), line]))
  const kept = [...lines].flatMap(([says, line]) =>
    alone(says) && !next.has(says) && !standing.has(says) ? [line] : [],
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
    out: [...new Map([...swap.out, ...told].map((each) => [each.id, each])).values()],
    away: new Map([...swap.away, ...fresh]),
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
