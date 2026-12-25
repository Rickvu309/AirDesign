import { charged, printsAwayNow, type printsOf } from "@airdesign/agent"
import * as doom from "@airdesign/doom"
import { blockOf, CallBudgetError, placementRules, rebuildOf, roomOfLayer, startRules } from "@airdesign/taste"

const rebuilder: doom.Author = { kind: "person", id: "airdesign" }

function sampleOf(name: string): Readonly<Record<string, unknown>> | undefined {
  const listed = blockOf(name)
  return listed && Object.fromEntries(Object.entries(listed.props).map(([key, { default: value }]) => [key, value]))
}

const wholePercent = 100

function shares(rows: readonly (readonly unknown[])[], draw: doom.Draw): readonly (readonly unknown[])[] {
  const weights = rows.map(() => 0.2 + draw())
  const total = weights.reduce((sum, each) => sum + each, 0)
  const values = weights.map((each) => Math.max(1, Math.round((each / total) * wholePercent)))
  values[values.length - 1]! += wholePercent - values.reduce((sum, each) => sum + each, 0)
  return rows.map((row, at) => [row[0], values[at], ...row.slice(2)])
}

const isShareRows = (value: readonly unknown[]): value is readonly (readonly unknown[])[] =>
  value.length > 1 &&
  value.every((row) => Array.isArray(row) && typeof row[1] === "number") &&
  Math.abs(value.reduce((sum: number, row) => sum + ((row as readonly number[])[1] ?? 0), 0) - wholePercent) < 0.5

const rising = (value: readonly unknown[]): boolean =>
  value.length > 1 &&
  value.every((each, at) => typeof each === "number" && (at === 0 || each > (value[at - 1] as number)))

function scaled(value: number, factor: number): number {
  if (value === 0) return 0
  const next = value * factor
  return Number.isInteger(value) ? Math.max(1, Math.round(next)) : Math.round(next * 100) / 100
}

function jittered(value: unknown, draw: doom.Draw, factor: number | undefined): unknown {
  if (Array.isArray(value) && isShareRows(value)) return shares(value, draw)
  if (Array.isArray(value) && rising(value)) return value
  if (Array.isArray(value)) {
    const own = factor ?? 0.5 + draw() * 0.5
    return value.map((each) => jittered(each, draw, own))
  }
  if (typeof value === "number" && factor !== undefined) return scaled(value, factor * (0.85 + draw() * 0.15))
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, jittered(each, draw, factor)]))
  return value
}

const blocksOf = (source: doom.Doom) => {
  const film = doom.deckProduct(source) === "motion"
  return (node: doom.Node) => doom.propOf(node, "origin") !== undefined && !(film && doom.shotOf(node) !== undefined)
}

function outermost(source: doom.Doom): readonly doom.Node[] {
  const deck = [...source.nodes.values()].find((node) => node.type === "deck")
  if (deck === undefined) return []
  const isBlock = blocksOf(source)
  const found: doom.Node[] = []
  const visit = (node: doom.Node) => {
    if (isBlock(node)) found.push(node)
    else for (const child of doom.childrenOf(source, node.id)) visit(child)
  }
  visit(deck)
  return found
}

export const rebuildMs = 10_000

export const rebuildLimits = { stretchMs: rebuildMs, callMs: rebuildMs } as const

export function* rebuiltBlockSteps(
  source: doom.Doom,
  draw: doom.Draw,
  prints?: ReturnType<typeof printsOf>,
): Generator<Promise<void> | undefined, doom.Doom> {
  let spent = false
  const { theme, size, values } = doom.deckOf(source)
  let minted = 0
  const mint = () => doom.nodeId(`kb:${String((minted += 1))}`)
  const isBlock = blocksOf(source)
  let view = source
  const landed = (once: string, writes: readonly doom.Write[]) =>
    doom.applyEdit(view, { once, author: rebuilder, writes, rev: doom.rev(view.rev + 1) })
  const detached = (nodes: readonly doom.Node[]): doom.Doom => {
    const first = nodes[0]
    if (first === undefined) return view
    const linked = nodes.flatMap((node) => [node, ...doom.descendantsOf(view, node.id)].filter(isBlock))
    const plain = landed(
      `detach-${first.id}`,
      linked.map((each) => ({ node: each.id, prop: "origin", value: null })),
    )
    if (!doom.isRefusal(plain)) return plain
    if (nodes.length > 1) {
      for (const node of nodes) view = detached([node])
      return view
    }
    const dropped = landed(`drop-${first.id}`, [{ node: first.id, prop: "parent", value: null }])
    return doom.isRefusal(dropped) ? view : dropped
  }
  const unbuilt: doom.Node[] = []
  for (const node of outermost(source)) {
    const origin = doom.propOf(node, "origin")!
    const sample = sampleOf(origin.block)
    if (spent) {
      unbuilt.push(node)
      continue
    }
    yield
    if (sample === undefined) {
      view = detached([node])
      continue
    }
    const room = roomOfLayer(node)
    const rebuilt = view
    for (const props of [jittered(sample, draw, undefined), sample]) {
      if (spent) break
      yield
      const attempt = () =>
        charged(() => {
          const { base, next } = rebuildOf(origin, props, { theme, size, values, room })
          const landed = doom.intentWrites(view, [{ op: "rebuild", target: node.id, base, next }], {
            mint,
            placement: placementRules,
            starts: startRules,
          })
          if ("refused" in landed) return undefined
          const applied = doom.applyEdit(view, {
            ...doom.onTop(view, { once: `rebuild-${node.id}`, author: rebuilder, writes: landed.writes }),
            rev: doom.rev(view.rev + 1),
          })
          return doom.isRefusal(applied) ? undefined : applied
        })
      let tried = prints === undefined ? undefined : printsAwayNow(attempt, prints)
      while (tried !== undefined && "warm" in tried) {
        yield tried.warm
        tried = printsAwayNow(attempt, prints!)
      }
      try {
        if (tried !== undefined && "error" in tried) throw tried.error
        const after = tried === undefined ? attempt() : tried.value
        if (after === undefined) continue
        view = after
        break
      } catch (error) {
        spent = error instanceof CallBudgetError
      }
    }
    if (spent && view === rebuilt) unbuilt.push(node)
    else if (view === rebuilt) view = detached([node])
  }
  return detached(unbuilt)
}
