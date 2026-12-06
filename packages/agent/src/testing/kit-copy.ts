import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { blocks, formats, styles } from "@airdesign/taste"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { blockChanges } from "./block-changes.js"
import { memoryDecks } from "./memory-decks.js"

const estimate = doom.measureWith({})

type Answer = Record<string, any>

export function agent(size = formats[0]!.size, initial?: ReadonlyMap<string, doom.Doom>) {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: testTheme, size, slides: [{ name: "Title", children: [] }] }).doom,
    initial,
  )
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(`airdesign_${name}`, args, session, host)
    return { ...result, fields: result.fields as Answer }
  }
  const made = async (options = {}) => {
    const { ok, fields } = await call("execute", { script: `createDeck(${JSON.stringify(options)})` })
    expect(ok, JSON.stringify(fields)).toBe(true)
    return fields as { deck: string; slides: string[] }
  }
  const fold = (deck: string) => decks.decks.get(deck as never)!
  return { call, made, fold }
}

export function treeOf(fold: doom.Doom, root: doom.NodeId): Readonly<Record<string, unknown>> {
  const node = fold.nodes.get(root)! as doom.Node & { readonly parent?: unknown }
  const { id: _id, rev: _rev, parent: _parent, ...props } = node
  const geometry = doom.propOf(node, "geometry")
  const joined = (end: doom.End) =>
    "node" in end ? { ...end, node: doom.propOf(fold.nodes.get(end.node), "name") ?? end.node } : end
  return {
    ...props,
    ...(geometry?.kind === "line"
      ? { geometry: { ...geometry, start: joined(geometry.start), end: joined(geometry.end) } }
      : {}),
    children: doom.childrenOf(fold, root).map(({ id }) => treeOf(fold, id)),
  }
}

function shard<T>(items: readonly T[], file: number, total: number): readonly T[] {
  if (total <= 1) return items
  return items.filter((_, index) => index % total === file - 1)
}

export function registerCopiedBlocks(file = 1, total = 1) {
  const copied = shard(blocks(), file, total)
  if (copied.length === 0) throw new Error(`no blocks in kit-copy file ${String(file)} of ${String(total)}`)
  for (const format of formats)
    for (const style of styles)
      describe(`${style.id} / ${format.name}`, () => {
        const setup = agent(format.size)
        let created: Awaited<ReturnType<typeof setup.call>>
        beforeAll(async () => {
          created = await setup.call("execute", {
            script: `createDeck(${JSON.stringify({ format: format.name, style: style.id })})`,
          })
        })
        if (file === 1)
          it("creates a deck for the block fixtures", () => {
            expect(created.ok, JSON.stringify(created.fields)).toBe(true)
          })
        for (const { name: block, props: schema } of copied) {
          describe(block, () => {
            const sampleWords = Object.fromEntries(
              (["title", "subtitle"] as const).flatMap((key) =>
                Object.hasOwn(schema, key)
                  ? [[key, (schema as Record<string, { default: unknown }>)[key]!.default]]
                  : [],
              ),
            )
            const changes = blockChanges[block]
            const props = changes === undefined ? {} : { ...sampleWords, ...changes }
            let fixture: { answer: Awaited<ReturnType<typeof setup.call>>; fold: doom.Doom } | undefined
            beforeAll(async () => {
              expect(created.ok, JSON.stringify(created.fields)).toBe(true)
              const { deck, slides } = created.fields as { deck: string; slides: string[] }
              const by = agent(format.size, new Map([[deck, setup.fold(deck)]]))
              const placed = await by.call("execute", {
                deck,
                script: `insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: { x: 120, y: 120 } })`,
              })
              expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
              const answer = await by.call("execute", {
                deck,
                script: `
              const props = ${JSON.stringify(props)}
              const rebuilt = "${placed.fields.result}"
              update({ target: rebuilt, props })
              const fresh = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: { x: 120, y: 480 }, ...props })
              ;[rebuilt, fresh, get({ target: rebuilt }).origin]
                `,
              })
              fixture = { answer, fold: by.fold(deck) }
            })
            afterAll(() => {
              fixture = undefined
            })
            it("rebuilds to the same block placed fresh", () => {
              const { answer, fold } = fixture!
              expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
              const [rebuilt, fresh, origin] = answer.fields.result
              expect(origin).toMatchObject({ block, props })
              expect(treeOf(fold, fresh), block).toEqual({
                ...treeOf(fold, rebuilt),
                box: { ...doom.propOf(fold.nodes.get(rebuilt), "box"), y: 480 },
              })
            })
          })
        }
      })
}
