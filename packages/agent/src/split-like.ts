import * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import type { SplitLayer } from "./split-groups.js"
import type { Split } from "./split-layers.js"
import { movesOf, pairsOf, type Sort, type Thing } from "./split-pairs.js"

type Held = { readonly props: Partial<doom.Props>; readonly name: string; readonly key: string; readonly in: Held[] }

const mostTold = 40

const sortOf = ({ props, in: held }: Held): Sort => {
  if (props.text !== undefined) return "words"
  const fills = props.fills ?? []
  if (fills.some(({ kind }) => kind === "image")) return "picture"
  return fills.length === 0 && held.length > 0 ? "group" : "shape"
}

function thingsIn(held: readonly Held[], wide: number, from = { x: 0, y: 0 }, up = ""): Thing[] {
  return held.flatMap((each): Thing[] => {
    const { box, text, fills } = each.props
    if (box === undefined) return []
    const at = { x: from.x + box.x, y: from.y + box.y }
    const own = {
      key: each.key,
      up,
      name: each.name,
      sort: sortOf(each),
      text: text?.chars ?? "",
      paint: JSON.stringify(fills ?? []),
      box: { x: at.x / wide, y: at.y / wide, w: box.w / wide, h: box.h / wide },
    }
    return [own, ...thingsIn(each.in, wide, at, each.key)]
  })
}

const nodeHeld = (view: doom.Doom, id: doom.NodeId): Held[] =>
  doom.childrenOf(view, id).map((node) => ({
    key: node.id,
    name: doom.propOf(node, "name") ?? "",
    props: {
      box: doom.propOf(node, "box"),
      text: doom.propOf(node, "text"),
      fills: doom.propOf(node, "fills"),
    } as Partial<doom.Props>,
    in: nodeHeld(view, node.id),
  }))

function partHeld(tree: readonly doom.TreeNode[], layers: readonly SplitLayer[], parent: number): Held[] {
  const parts = layers.filter((layer) => layer.parent === parent)
  const nodes = tree.slice(tree.length - parts.length)
  return parts.map((part, at) => ({
    key: String(part.id),
    name: part.name,
    props: (nodes[at]!.props ?? {}) as Partial<doom.Props>,
    in: partHeld(nodes[at]!.children ?? [], layers, part.id),
  }))
}

export type Likeness = {
  readonly names: ReadonlyMap<number, string>
  readonly tell: (ids: ReadonlyMap<number, string>) => {
    readonly same: number
    readonly changed: readonly string[]
    readonly moved: readonly string[]
    readonly added: readonly string[]
    readonly gone: readonly string[]
  }
}

const some = (list: readonly string[]) =>
  list.length > mostTold ? [...list.slice(0, mostTold), `and ${String(list.length - mostTold)} more`] : list

export function likenessOf(view: doom.Doom, like: doom.Node, piece: doom.TreeNode, split: Split): Likeness {
  const page = split.layers.find(({ parent }) => parent < 0)!
  const hasPage = (piece.children ?? []).length > split.layers.filter(({ parent }) => parent === page.id).length
  const whole = nodeHeld(view, like.id)
  const [first] = whole
  const bare = hasPage && first?.name === "Page" && first.in.length === 0 ? whole.slice(1) : whole
  const was = thingsIn(bare, doom.propOf(like, "box")!.w)
  const wide = (piece.props as Partial<doom.Props>).box!.w
  const now = thingsIn(partHeld(piece.children ?? [], split.layers, page.id), wide)
  const pairs = pairsOf(now, was)
  const moves = movesOf(pairs)
  const names = new Map(pairs.map((pair) => [Number(pair.now.key), pair.was.name]))
  const taken = new Set([...was, ...now].map(({ name }) => name))
  const old = new Set(was.map(({ name }) => name))
  const fresh = now.filter(({ key }) => !names.has(Number(key)))
  for (const { key, name } of fresh) {
    let [own, count] = [name, 1]
    while (count === 1 ? old.has(own) : taken.has(own)) own = `${name} ${String((count += 1))}`
    taken.add(own)
    names.set(Number(key), own)
  }
  const kept = new Set(pairs.flatMap((pair) => [pair.now, pair.was]))
  const alone = (things: readonly Thing[]) => {
    const lone = new Set(things.filter((each) => !kept.has(each)).map(({ key }) => key))
    return things.filter(({ key, up }) => lone.has(key) && !lone.has(up))
  }
  return {
    names,
    tell: (ids) => ({
      same: pairs.length,
      changed: some(
        pairs
          .toSorted((a, b) => Number(b.now.sort === "words") - Number(a.now.sort === "words"))
          .flatMap((pair) => {
            const id = ids.get(Number(pair.now.key))!
            if (pair.now.sort === "words" && pair.was.sort === "words" && pair.now.text !== pair.was.text)
              return [`${id} ${quote(pair.was.name)} now says ${quote(pair.now.text)}`]
            const other = pair.now.sort === "shape" && pair.now.paint !== pair.was.paint
            return other ? [`${id} ${quote(pair.was.name)} has another color`] : []
          }),
      ),
      moved: some(
        moves.map(({ pair, across, down }) => {
          const ways = [
            [across, "right", "left"],
            [down, "down", "up"],
          ] as const
          const far = ways.flatMap(([by, more, less]) =>
            Math.abs(by * wide) < 1 ? [] : [`${by > 0 ? more : less} ${String(Math.round(Math.abs(by * wide)))}`],
          )
          return `${ids.get(Number(pair.now.key))!} ${quote(pair.was.name)} moved ${far.join(" and ")}`
        }),
      ),
      added: some(alone(now).map(({ key }) => `${ids.get(Number(key))!} ${quote(names.get(Number(key))!)}`)),
      gone: some(alone(was).map(({ key, name }) => `${key} ${quote(name)}`)),
    }),
  }
}
