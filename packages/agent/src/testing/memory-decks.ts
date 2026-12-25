import { readDeckId, type DeckId, type DoomRefusal, type TemplateSummary } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { starts, testTheme } from "@airdesign/doom/testing"

import type { DeckHost, Landed } from "../deck-host.js"
import { shortHash } from "../once-ids.js"

export type MemoryDecks = DeckHost & {
  readonly decks: Map<DeckId, doom.Doom>
  readonly media: Map<DeckId, Map<string, Uint8Array>>
}

const digestOf = async (bytes: Uint8Array) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes)))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")

export type MemoryTemplate = {
  readonly summary: TemplateSummary
  readonly fold: doom.Doom
  readonly invited?: boolean
  readonly imagesGone?: boolean
}

const readable = ({ summary, invited }: MemoryTemplate) =>
  summary.mine || invited === true || summary.visibility !== "restricted"

const inScope = ({ summary, invited }: MemoryTemplate, scope: string) => {
  const mine = summary.mine
  const shared = !mine && invited === true
  const community = summary.visibility === "community"
  if (scope === "mine") return mine
  if (scope === "shared") return shared
  if (scope === "community") return community
  return mine || shared || community
}

const found = (template: MemoryTemplate, query: string | undefined) =>
  query === undefined ||
  [template.summary.name, template.summary.description, ...template.summary.tags].some((words) =>
    words.toLowerCase().includes(query.toLowerCase()),
  )

const refusal = (kind: Exclude<DoomRefusal["refusal"], "edit">): DoomRefusal => ({ ok: false, refusal: kind })

export function memoryDecks(
  start: () => doom.Doom,
  initial: ReadonlyMap<string, doom.Doom> = new Map(),
  templates: readonly MemoryTemplate[] = [],
): MemoryDecks {
  const templateOf = (id: string) => templates.find((each) => each.summary.template === id && readable(each))
  const decks = new Map<DeckId, doom.Doom>()
  const logs = new Map<DeckId, { edit: doom.Landed; replaced: unknown }[]>()
  const reads = new Map<string, doom.Rev>()
  const bases = new Map<DeckId, doom.Doom>()
  const media = new Map<DeckId, Map<string, Uint8Array>>()
  for (const [id, fold] of initial) {
    const read = readDeckId(id)
    if (!read.ok) throw new Error(id)
    decks.set(read.deck, fold)
    bases.set(read.deck, fold)
  }
  const edit: DeckHost["edit"] = async (deck, sent): Promise<Landed | DoomRefusal> => {
    const fold = decks.get(deck)
    if (fold === undefined) return refusal("deck")
    const read = doom.readEdit(JSON.parse(JSON.stringify(sent)), fold)
    if (doom.isRefusal(read)) return { ok: false, refusal: "edit", ...read }
    const replaced = doom.replacedBy(fold, read)
    const landed = { ...read, rev: doom.rev(fold.rev + 1) }
    const next = doom.applyEdit(fold, landed)
    if (doom.isRefusal(next)) return { ok: false, refusal: "edit", ...next }
    if (next === fold) return { ok: true, deck, rev: fold.onces.get(read.once) ?? fold.rev }
    decks.set(deck, next)
    const log = logs.get(deck) ?? []
    log.push(JSON.parse(JSON.stringify({ edit: landed, replaced })))
    logs.set(deck, log)
    return { ok: true, deck, rev: landed.rev }
  }
  const host: MemoryDecks = {
    account: "test-account",
    sendFeedback: async () => ({ ok: true }),
    admit: async () => ({ ok: true }),
    decks,
    media,
    models: {
      keep: async (deck, bytes) => {
        const sha256 = await digestOf(bytes)
        const held = media.get(deck) ?? media.set(deck, new Map()).get(deck)!
        held.set(sha256, bytes)
        return sha256
      },
      read: async (deck, sha256s) =>
        new Map(
          sha256s.flatMap((sha256) => {
            const bytes = media.get(deck)?.get(sha256)
            return bytes === undefined ? [] : [[sha256, bytes] as const]
          }),
        ),
    },
    landedAt: async (deck, once) => decks.get(deck)?.onces.get(once),
    agentReads: {
      last: async (deck, agent) => reads.get(`${deck}:${agent}`),
      remember: async (deck, agent, rev) => {
        const key = `${deck}:${agent}`
        if (rev > (reads.get(key) ?? -1)) reads.set(key, rev)
      },
      writers: async (deck, revs) => {
        const wanted = new Set(revs)
        return new Map(
          (logs.get(deck) ?? []).flatMap(({ edit }) =>
            wanted.has(edit.rev) ? [[edit.rev, edit.author] as const] : [],
          ),
        )
      },
    },
    withUndo: async (deck, undo) =>
      undo({
        ...host,
        undoRevs: async (_deck, agent) =>
          new Set(
            (logs.get(deck) ?? []).flatMap(({ edit }) =>
              edit.author.kind === "agent" && edit.author.id === agent && edit.runUndo?.undone === true
                ? [edit.rev]
                : [],
            ),
          ),
      }),
    list: async () => ({
      ok: true,
      decks: [...decks].map(([deck, fold]) => ({
        deck,
        name: doom.deckName(fold),
        product: doom.deckProduct(fold),
        rev: fold.rev,
      })),
    }),
    create: async ({ name: asked, theme }, once) => {
      const name = asked ?? starts.deckName.deck
      const read = readDeckId(`d${shortHash(once)}`)
      if (!read.ok) return refusal("deck")
      if (!decks.has(read.deck)) {
        const fresh = start()
        decks.set(read.deck, fresh)
        bases.set(read.deck, fresh)
      }
      const present = decks.get(read.deck)!
      if (doom.deckName(present) === name && theme === undefined)
        return { ok: true, deck: read.deck, rev: present.rev, fold: present }
      const named = await edit(read.deck, {
        once: "name",
        author: { kind: "person", id: "start" },
        writes: [
          { node: deckNode(present), prop: "name", value: name },
          ...(theme === undefined ? [] : [{ node: deckNode(present), prop: "theme" as const, value: theme }]),
        ],
      })
      if (!named.ok) return named
      const fold = decks.get(read.deck)!
      return { ok: true, deck: read.deck, rev: fold.rev, fold }
    },
    templates: async ({ query, scope, product, limit }) => ({
      ok: true,
      templates: templates
        .filter((each) => inScope(each, scope) && found(each, query))
        .filter(({ fold }) => product === undefined || doom.deckProduct(fold) === product)
        .slice(0, limit)
        .map((each) => each.summary),
    }),
    template: async (id) => {
      const template = templateOf(id)
      return template === undefined ? { ok: false, refusal: "missing" } : { ok: true, template: template.summary }
    },
    createFromTemplate: async (id, asked, once) => {
      const template = templateOf(id)
      if (template === undefined) return { ok: false, refusal: "missing" }
      if (template.imagesGone === true) return { ok: false, refusal: "images" }
      const read = readDeckId(`d${shortHash(once)}`)
      if (!read.ok) return refusal("deck")
      if (!decks.has(read.deck)) {
        decks.set(read.deck, template.fold)
        bases.set(read.deck, template.fold)
        if (asked !== undefined) {
          const named = await edit(read.deck, {
            once: "name",
            author: { kind: "person", id: "start" },
            writes: [{ node: deckNode(template.fold), prop: "name", value: asked }],
          })
          if (!named.ok) return named
        }
      }
      const fold = decks.get(read.deck)!
      return { ok: true, deck: read.deck, rev: fold.rev, fold }
    },
    createFromDeck: async (from, asked, once) => {
      const source = decks.get(from)
      if (source === undefined) return { ok: false, refusal: "missing" }
      const read = readDeckId(`d${shortHash(once)}`)
      if (!read.ok) return refusal("deck")
      const copy = doom.applyEdit(doom.emptyDoom, { ...doom.liveClone(source), rev: doom.rev(1) })
      if (doom.isRefusal(copy)) return refusal("payload")
      decks.set(read.deck, copy)
      bases.set(read.deck, copy)
      if (asked !== undefined) {
        const named = await edit(read.deck, {
          once: "name",
          author: { kind: "person", id: "start" },
          writes: [{ node: deckNode(copy), prop: "name", value: asked }],
        })
        if (!named.ok) return named
      }
      const fold = decks.get(read.deck)!
      return { ok: true, deck: read.deck, rev: fold.rev, fold }
    },
    open: async (deck) => {
      const fold = decks.get(deck)
      return fold === undefined
        ? refusal("deck")
        : { ok: true, deck, rev: fold.rev, fold: { ...fold, onces: new Map() } }
    },
    edit,
    run: async (deck, run) => {
      if (!decks.has(deck)) return refusal("deck")
      const log = logs.get(deck) ?? []
      const turns = log.filter(({ edit }) => edit.runUndo?.run === run)
      const start = turns.findLast(({ edit }) => edit.runUndo?.undone === false)?.edit.rev ?? 0
      const rows = log.filter(
        ({ edit }) =>
          (edit.author.run === run || edit.runUndo?.run === run) && edit.runUndo?.undone !== true && edit.rev >= start,
      )
      const last = turns.at(-1)
      const bases = new Set(
        last?.edit.writes.flatMap(({ blockUndo, base }) =>
          blockUndo === "discard" && base !== undefined ? [base] : [],
        ),
      )
      const undone =
        last?.edit.runUndo?.undone === true
          ? {
              edit: last.edit,
              replaced: last.replaced as unknown[],
              inserts: log.filter(({ edit }) => bases.has(edit.rev)).map(({ edit }) => edit),
              expired: false,
            }
          : undefined
      return {
        ok: true,
        edits: rows.map((row) => row.edit),
        replaced: rows.map((row) => row.replaced),
        ...(undone === undefined ? {} : { undone }),
      }
    },
    positionsAt: async (deck, rev) => {
      let fold = bases.get(deck)
      if (fold === undefined) return undefined
      for (const { edit } of logs.get(deck) ?? []) {
        if (edit.rev > rev) break
        const landed = doom.readLanded(edit, fold)
        if (doom.isRefusal(landed)) return undefined
        const next = doom.applyEdit(fold, landed)
        if (doom.isRefusal(next)) return undefined
        fold = next
      }
      return fold
    },
  }
  return host
}

function deckNode(fold: doom.Doom): doom.NodeId {
  for (const node of fold.nodes.values()) if (node.type === "deck") return node.id
  throw new Error("a deck has a deck node")
}

export function started(): doom.Doom {
  return doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Title",
        children: [
          { type: "shape", name: "Title", props: { role: "title", text: doom.textFromMarkdown("Untitled", "title") } },
        ],
      },
    ],
  }).doom
}
