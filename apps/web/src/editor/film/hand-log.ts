import * as doom from "@airdesign/doom"
import type { EditorClient } from "../deck-session/index"
import { thingName } from "../film-touch/index"

type Field = { readonly was: unknown; readonly made: unknown; readonly view: doom.Doom }
type Changed = {
  readonly was: doom.Node | undefined
  readonly view: doom.Doom
  readonly made: doom.Node | undefined
  readonly fields: ReadonlyMap<string, Field>
}
type Changes = ReadonlyMap<doom.NodeId, Changed>

const [told, whole] = [30, 6000]
const longest = { was: 400, now: 90 }
const words = {
  opening:
    "By hand, since your last answer, the person changed what is listed here, each from its old to its new value. It is their choice: leave it as it is now unless they ask for it. When they want something back the way it was, they mean the old value here, also where they moved it and you did not. ",
  gone: "deleted, with all that was still in it",
  added: "added, with all that is in it",
  more: (count: number) => `${String(count)} more`,
  after: (id: string, over: string) => `its place, was right after ${id} in ${over}`,
  first: (over: string) => `its place, was the first in ${over}`,
  moves: (was: string) => `its moves, were ${was}`,
}
const quiet: ReadonlySet<string> = new Set(["type", "nameFollows", "hand", "bound"])
const photo = "material."

function shown(value: unknown, most: number): string {
  const said = [...(JSON.stringify(typeof value === "number" ? Math.round(value * 1000) / 1000 : value) ?? "none")]
  return said.length > most ? `${said.slice(0, most).join("")}\u2026` : said.join("")
}

const fromTo = (name: string, was: unknown, now: unknown) =>
  `${name} ${shown(was, longest.was)} to ${shown(now, longest.now)}`

const inParts = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const alike = (all: readonly object[] = []) => (all.every((each) => doom.sameValue(each, all[0])) ? all[0] : all)

function partsOf(node: doom.Node | undefined, prop: string): Readonly<Record<string, unknown>> {
  const value: unknown = doom.propOf(node, prop as doom.PropName)
  if (prop === "parent" || prop === "motion") return { "": value }
  if (prop === "text") {
    const { chars, spans = [], paras, ...rest } = doom.propOf(node, "text") ?? {}
    return {
      words: chars,
      look: alike(spans.map(({ end: _end, ...look }) => look)),
      paras: alike(paras),
      spans,
      ...rest,
    }
  }
  if (prop !== "origin") return inParts(value) ? value : { "": value }
  const shot = inParts(value) ? value.props : undefined
  return inParts(shot) && "actors" in shot ? shot : {}
}

function changedIn(was: doom.Node | undefined, now: doom.Node | undefined, prop: string): readonly string[] {
  const [from, to] = [partsOf(was, prop), partsOf(now, prop)]
  const changed = [...new Set([...Object.keys(from), ...Object.keys(to)])].filter(
    (key) => !doom.sameValue(from[key], to[key]) && !(prop === "film" && key.startsWith(photo)),
  )
  const spans = changed.includes("words") || changed.includes("look")
  return changed.flatMap((key) => (spans && prop === "text" && key === "spans" ? [] : [`${prop}/${key}`]))
}

function valueAt(node: doom.Node | undefined, field: string): unknown {
  const at = field.indexOf("/")
  return partsOf(node, field.slice(0, at))[field.slice(at + 1)]
}

function placeIn(view: doom.Doom, id: doom.NodeId): string {
  const over = doom.parentOf(view.nodes.get(id))?.id
  const beside = over === undefined ? [] : doom.childrenOf(view, over).map((each) => each.id)
  const before = beside[beside.indexOf(id) - 1]
  return before === undefined ? words.first(String(over)) : words.after(before, String(over))
}

function said(field: string, id: doom.NodeId, { was, view }: Field, now: unknown): string {
  if (field === "parent/") return placeIn(view, id)
  if (field === "motion/") return words.moves(shown(was, longest.was))
  const at = field.indexOf("/")
  return fromTo(field.slice(at + 1) || field.slice(0, at), was, now)
}

function lineOf(view: doom.Doom, id: doom.NodeId, { was, view: old, made, fields }: Changed): string | undefined {
  const now = view.nodes.get(id)
  const [lived, lives] = [doom.isLive(was), doom.isLive(now)]
  if (!lived && !lives) return undefined
  const named = `${id} (${shown(thingName(lived ? old : view, id), longest.now)})`
  if (now === undefined || !lives) return doom.isLive(made) ? undefined : `${named}: ${words.gone}`
  if (!lived) return `${named}: ${words.added}`
  const changed = [...fields].flatMap(([field, each]) => {
    const to = valueAt(now, field)
    return doom.sameValue(each.was, to) || !doom.sameValue(each.made, to) ? [] : [{ field, each, to }]
  })
  const has = (part: string) => changed.some(({ field }) => field.startsWith(part))
  const [placed, typed] = [has("box/"), has("text/words")]
  const kept = changed.filter(({ field }) => !(placed && field === "motion/") && !(typed && field === "box/h"))
  return kept.length === 0
    ? undefined
    : `${named}: ${kept.map(({ field, each, to }) => said(field, id, each, to)).join(", ")}`
}

function joined(first: Changed | undefined, next: Changed): Changed {
  if (first === undefined) return next
  const fields = new Map(first.fields)
  for (const [name, field] of next.fields) {
    const known = fields.get(name)
    fields.set(name, known && doom.sameValue(known.made, field.was) ? { ...known, made: field.made } : field)
  }
  return { ...first, made: next.made, fields }
}

function shortened(lines: readonly string[]): readonly string[] {
  let size = 0
  const fit: string[] = []
  for (const line of lines) {
    if (fit.length === told || size + line.length > whole) continue
    fit.push(line)
    size += line.length
  }
  return fit.length === lines.length ? lines : [...fit, words.more(lines.length - fit.length)]
}

export function handLog(client: Pick<EditorClient, "pending" | "subscribe" | "view">) {
  let before = client.view()
  let seen: ReadonlySet<string> = new Set(client.pending().map(({ once }) => once))
  let changes = new Map<doom.NodeId, Changed>()
  let unheard: Changes = new Map()

  function write(edit: doom.Edit) {
    const now = client.view()
    const parts = edit.writes.map(({ node, prop }) => [node, String(prop).split(".")[0]!] as const)
    const done = new Set<string>()
    for (const [node, name] of parts) {
      const [was, made] = [before.nodes.get(node), now.nodes.get(node)]
      const isOwn = quiet.has(name) || (made?.type === "deck" && name === "name")
      if (isOwn || done.has(`${node} ${name}`)) continue
      done.add(`${node} ${name}`)
      const fields = new Map(
        changedIn(was, made, name).map((field) => [
          field,
          { was: valueAt(was, field), made: valueAt(made, field), view: before },
        ]),
      )
      if (fields.size > 0) changes.set(node, joined(changes.get(node), { was, view: before, made, fields }))
    }
  }

  const close = client.subscribe(() => {
    const pending = client.pending()
    for (const edit of pending)
      if (!seen.has(edit.once) && edit.author.kind === "person" && edit.runUndo === undefined) write(edit)
    seen = new Set(pending.map(({ once }) => once))
    before = client.view()
  })

  function say(): string | undefined {
    const view = client.view()
    const all = new Map(unheard)
    for (const [id, each] of changes) all.set(id, joined(all.get(id), each))
    unheard = all
    changes = new Map()
    const goneWith = (id: doom.NodeId, { view: old }: Changed) => {
      if (doom.onDeck(view.nodes, id)) return false
      let over = doom.parentOf(old.nodes.get(id))?.id
      while (over !== undefined && !(all.has(over) && !doom.isLive(view.nodes.get(over))))
        over = doom.parentOf(old.nodes.get(over))?.id
      return over !== undefined
    }
    const cameWith = (id: doom.NodeId, { was }: Changed) => {
      const over = doom.isLive(was) ? undefined : doom.parentOf(view.nodes.get(id))?.id
      const held = over === undefined ? undefined : all.get(over)
      return held !== undefined && !doom.isLive(held.was)
    }
    const inTold = (id: doom.NodeId, each: Changed) => goneWith(id, each) || cameWith(id, each)
    const lines = [...all].flatMap(([id, each]) => (inTold(id, each) ? [] : (lineOf(view, id, each) ?? [])))
    return lines.length === 0 ? undefined : `${words.opening}${shortened(lines).join("; ")}.`
  }

  const heard = () => void (unheard = new Map())

  return { close, say, heard }
}
