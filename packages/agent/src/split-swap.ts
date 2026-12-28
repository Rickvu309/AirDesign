import * as doom from "@airdesign/doom"

import type { TraceCrop } from "./deck-host.js"
import { addedTo } from "./split-added.js"
import { covered, coversOf, isOver, keptOut, placedWith } from "./split-hidden.js"
import { liftedIn } from "./split-lift.js"
import type { Check } from "./split-check.js"
import { heldOf, thingsIn } from "./split-like.js"
import {
  type Both,
  heldAll,
  type Match,
  matchOf,
  type Part,
  saysOf,
  type Screen,
  type ScreenPart,
} from "./split-match.js"
import { mergedLooks } from "./split-merge.js"
import { placesIn } from "./split-place.js"
import { shownParts } from "./split-piece.js"
import { sameWords } from "./split-says.js"
import { finest, redrawn, type Values } from "./split-redraw.js"

type Redraw = Extract<doom.Intent, { readonly op: "redraw" }>
type Laid = {
  readonly wide: number
  readonly scale: number
  readonly sharp: boolean
  readonly original: { readonly box: doom.Props["box"]; readonly fills: doom.Props["fills"] }
  readonly messages: Messages
}
export type Messages = { readonly old?: string | undefined; readonly over?: TraceCrop | undefined }
export type Swap = {
  readonly intent: Redraw
  readonly changed: ReadonlyMap<doom.NodeId, string>
  readonly moved: readonly doom.NodeId[]
  readonly added: readonly string[]
  readonly gone: readonly string[]
  readonly kept: readonly doom.NodeId[]
  readonly names: ReadonlyMap<doom.NodeId, string>
  readonly doubted: ReadonlyMap<string, string>
  readonly unsure: readonly Doubt[]
  readonly lost: readonly string[]
  readonly left: readonly Doubt[]
  readonly out: readonly Doubt[]
  readonly away: ReadonlyMap<string, string>
  readonly stale: readonly Doubt[]
  readonly message?: string
}

export type Doubt = { readonly id: doom.NodeId; readonly reads: string }

const uncovered = 0.05

const unpainted = { fills: null, strokes: null, effects: null } as const

const filled = (fills: doom.Props["fills"] | undefined) => (fills === undefined ? {} : { fills })

function referredTo(motion: doom.Props["motion"] | undefined): readonly string[] {
  const found: string[] = []
  const walk = (value: unknown): void => {
    if (typeof value === "string") found.push(value)
    else if (typeof value === "object" && value !== null) for (const each of Object.values(value)) walk(each)
  }
  walk(motion?.moves)
  return found
}

const isUnder = ({ thing: { box } }: Part, over: TraceCrop | undefined, wide: number) => {
  const [x, y] = [(box.x + box.w / 2) * wide, (box.y + box.h / 2) * wide]
  return over !== undefined && x > over.x && x < over.x + over.w && y > over.y && y < over.y + over.h
}

function goneFrom({ film, filmBy, both, known, above }: Match, isCovered: (own: Part) => boolean) {
  const missing = film.filter((own) => known(own) && both(own) === undefined)
  const lost = new Set(missing.filter((own) => !isCovered(own)).map(({ thing }) => thing.key))
  const holding = new Set(
    film.flatMap((own) => (lost.has(own.thing.key) ? [] : above(own).map(({ thing }) => thing.key))),
  )
  const away = [...lost].filter((key) => !holding.has(key))
  const whole = away.filter((key) => {
    const { up } = filmBy.get(key)!.thing
    return !lost.has(up) || holding.has(up)
  })
  const covered = missing.filter(({ thing }) => !lost.has(thing.key) && thing.sort === "words")
  return {
    covered,
    gone: whole as doom.NodeId[],
    emptied: [...lost].filter((key) => holding.has(key)) as doom.NodeId[],
  }
}

function losing(view: doom.Doom, frame: doom.Node, gone: readonly doom.NodeId[]): string[] {
  const away = new Set<string>(gone.flatMap((id) => [id, ...doom.descendantsOf(view, id).map((each) => each.id)]))
  return doom.descendantsOf(view, doom.slideOf(view, frame.id) ?? frame.id).flatMap((node) => {
    const motion = doom.propOf(node, "motion")
    const told = away.has(node.id) ? motion !== undefined : referredTo(motion).some((id) => away.has(id))
    return told ? [doom.propOf(node, "name") ?? node.id] : []
  })
}

function thingsOver(view: doom.Doom, frame: doom.Node, wide: number): Pick<Part, "held" | "thing">[] {
  const box = doom.propOf(frame, "box")!
  if (box.rotation !== 0 || box.flipH || box.flipV) return []
  const row = doom.childrenOf(view, doom.parentOf(frame)!.id)
  const held = heldOf(view, row.slice(row.findIndex(({ id }) => id === frame.id) + 1))
  const things = thingsIn(held, wide, { x: -box.x, y: -box.y })
  const known = new Map(heldAll(held).map((each) => [each.key, each]))
  return things.map((thing) => ({ thing, held: known.get(thing.key)! }))
}

function staleOutside(view: doom.Doom, frame: doom.Node, { was, filmFor, freshOf }: Match): Doubt[] {
  const inside = new Set(doom.descendantsOf(view, frame.id))
  const slide = doom.slideOf(view, frame.id) ?? frame.id
  const others = doom.descendantsOf(view, slide).filter((node) => !inside.has(node))
  return was.flatMap((old) => {
    const fresh = freshOf(old)
    if (filmFor(old) !== undefined || old.thing.sort !== "words") return []
    if (fresh !== undefined && sameWords(saysOf(fresh), old.thing.text)) return []
    const reads = fresh === undefined ? "" : saysOf(fresh)
    const own = others.filter(
      (node) => doom.propOf(node, "name") === old.held.name && doom.propOf(node, "text")?.chars === old.thing.text,
    )
    return own.map(({ id }) => ({ id, reads }))
  })
}

export function swapOf(
  view: doom.Doom,
  frame: doom.Node,
  screens: readonly [Screen, Screen],
  { wide, scale, sharp, original, messages }: Laid,
): { readonly swap: Swap; readonly check: Check } {
  const { parts: held, original: under, page } = shownParts(view, frame.id)
  const old = held.filter((node) => doom.propOf(node, "hidden") === true && doom.propOf(node, "name") === messages.old)
  const parts = held.filter((node) => !old.includes(node))
  const match = matchOf(view, parts, screens, wide)
  const { film, filmBy, both, above } = match
  const props = new Map<doom.NodeId, Values>()
  const set = (id: doom.NodeId, values: Values) => {
    if (Object.keys(values).length > 0) props.set(id, { ...props.get(id), ...values })
  }
  const boxOf = ({ held }: Part) =>
    (props.get(held.key as doom.NodeId)?.box as doom.Props["box"] | undefined) ?? held.props.box!
  const places = placesIn(match, scale, boxOf)
  const covers = coversOf(match, thingsOver(view, frame, wide))
  const {
    out: apart,
    astray,
    away: hiddenOf,
  } = keptOut(match, (own) => covers.flatMap(({ thing, under }) => (under.includes(own) ? [thing] : [])))
  const out = new Set(apart)
  const changed = new Map<doom.NodeId, string>()
  const [moved, kept]: [doom.NodeId[], doom.NodeId[]] = [[], []]
  const [unsure, left]: [Doubt[], Doubt[]] = [[], []]
  const veiled = new Map<doom.NodeId, string>()
  const veil = (own: Part, { fresh, old }: Both) => {
    const id = own.held.key as doom.NodeId
    const { box: _box, ...look } = redrawn(own, { fresh, old }, places, { scale, sharp, keptOut: false }).values
    const isInHidden = above(own).some(({ held }) => held.props.hidden === true)
    set(id, isInHidden ? look : { ...look, hidden: true })
    const text = (look["text"] ?? own.held.props.text) as doom.Props["text"] | undefined
    veiled.set(id, look["text"] === null || text === undefined ? saysOf(fresh) : text.chars)
  }
  for (const own of film) {
    const pair = both(own)
    if (pair === undefined) continue
    const id = own.thing.key as doom.NodeId
    if (astray.has(pair.fresh) && sameWords(own.thing.text, pair.old.thing.text)) {
      set(id, redrawn(own, pair, places, { scale, sharp, keptOut: true }).values)
      veil(own, pair)
      continue
    }
    const made = redrawn(own, pair, places, { scale, sharp, keptOut: out.has(pair.fresh) })
    set(id, made.values)
    if (made.says !== undefined) changed.set(id, made.says)
    if (made.moved === true) moved.push(id)
    if (made.kept === true) kept.push(id)
    if (made.unsure !== undefined) unsure.push({ id, reads: made.unsure })
    if (made.left !== undefined) left.push({ id, reads: made.left })
  }
  const placed = placedWith(match, wide, boxOf)
  for (const cover of covers) {
    const box = placed.follow(cover)
    if (cover.own !== undefined && box !== undefined) set(cover.own.held.key as doom.NodeId, { box })
    const over = cover.own === undefined ? cover.thing : placed.moved(cover.own)
    for (const own of cover.under) {
      const pair = both(own)
      if (pair === undefined || covered(over, placed.moved(own)) > covered(cover.thing, own.thing) - uncovered) continue
      veil(own, pair)
    }
  }
  for (const { thing, under } of covers.filter(({ own }) => own === undefined)) {
    const known = new Set(under.map((own) => both(own)?.fresh))
    const film = new Map(match.film.map((own) => [both(own)?.fresh, own]))
    for (const part of match.now) {
      if (part.thing.sort !== "words" || known.has(part) || out.has(part)) continue
      const own = film.get(part)
      if (own !== undefined && isOver(thing, placed.moved(own))) veil(own, both(own)!)
      if (own === undefined && match.isNew(part) && isOver(thing, part.thing)) out.add(part)
    }
  }
  const { covered: unseen, gone, emptied } = goneFrom(match, (own) => isUnder(own, messages.over, wide))
  for (const { held } of unseen) if (held.props.hidden !== true) left.push({ id: held.key as doom.NodeId, reads: "" })
  const lifted = liftedIn(match, ({ held }) => props.get(held.key as doom.NodeId)?.["hidden"] === true)
  const stands = new Map(film.map((own) => [own, placed.moved(own)]))
  const boxes = lifted.map(({ over, own }) => {
    const holds = view.nodes.get(over.held.key as doom.NodeId)!.type !== "shape"
    return places.under(own, holds ? over : match.above(over)[0])
  })
  for (const [at, { own }] of lifted.entries()) set(own.held.key as doom.NodeId, { box: boxes[at] })
  for (const { own: cover, under } of covers) {
    if (cover === undefined) continue
    const isUnder = (over: Part) => film.indexOf(cover) < film.indexOf(over) || match.above(cover).includes(over)
    const over = lifted.filter(
      ({ over, own }) => (under.includes(own) || isOver(stands.get(cover)!, stands.get(own)!)) && isUnder(over),
    )
    for (const { own } of over) {
      veil(own, both(own)!)
    }
  }
  for (const id of emptied) set(id, unpainted)
  const { added, names, doubted, away, read } = addedTo({
    view,
    frame,
    match,
    under: (page ?? under)?.id ?? null,
    keptOut: out,
    places,
    lifted,
  })
  const paper = page ?? frame
  const [was, now] = screens
  const off = finest * scale
  set(paper.id, mergedLooks(filled(doom.propOf(paper, "fills")), filled(was.fills), filled(now.fills), off).props)
  if (under !== undefined) set(under.id, original)
  const swap: Swap = {
    intent: {
      op: "redraw",
      target: frame.id,
      props: props as Redraw["props"],
      added,
      gone: [...gone, ...old.map(({ id }) => id)],
    },
    changed,
    moved,
    added: names,
    gone: gone.map((id) => filmBy.get(id)!.held.name),
    kept,
    names: new Map(film.map(({ held }) => [held.key as doom.NodeId, held.name])),
    unsure,
    doubted,
    lost: losing(view, frame, gone),
    left,
    out: [...veiled].map(([id, reads]) => ({ id, reads })),
    away,
    stale: staleOutside(view, frame, match),
  }
  const pictures = (of: readonly Part[], each: (own: Part) => ScreenPart | undefined) =>
    new Map(
      of.flatMap((own) => {
        const part = each(own)
        return part === undefined ? [] : [[own.held.key, saysOf(part)] as const]
      }),
    )
  return {
    swap,
    check: {
      leftOut: new Set([
        ...old.flatMap(({ id }) => doom.descendantsOf(view, id).map((each) => each.id)),
        ...match.was.filter(match.isLeftOut).flatMap((part) => match.filmFor(part)?.held.key ?? []),
      ]),
      away: [...hiddenOf].flatMap((part) => {
        const [own, read, fresh] = [match.filmFor(part), saysOf(part), match.freshOf(part)]
        const held = own?.thing.text ?? ""
        const isOther = held !== "" && !sameWords(held, read)
        const isHidden = own?.held.props.hidden === true
        const stays = fresh !== undefined && sameWords(saysOf(fresh), read)
        const isChanged = fresh !== undefined && !stays
        const isRewritten = isOther && !isHidden
        return (isOther && isHidden ? [read, held] : [read]).map((says) => ({ says, isRewritten, stays, isChanged }))
      }),
      now: match.now.map(saysOf),
      own: new Set(film.filter((own) => !match.known(own)).map(({ held }) => held.key)),
      reads: [
        pictures(
          film.filter(({ thing }) => thing.sort !== "words"),
          (own) => both(own)?.old,
        ),
        new Map([...pictures(film, (own) => both(own)?.fresh), ...read]),
      ],
    },
  }
}
