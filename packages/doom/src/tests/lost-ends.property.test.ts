import fc from "fast-check"
import { expect, it } from "vitest"
import { applyBeforeFreeing } from "../history/apply-edit.js"
import { doomFromTree, type TreeNode } from "../history/doom-tree.js"
import type { Doom, Landed, Node, Write } from "../model/doom.js"
import { onDeck, parentOf, propOf } from "../model/doom-walk.js"
import type { End } from "../model/geometry.js"
import { type NodeId, rev } from "../model/ids.js"
import { isRefusal, orderKeyBetween } from "../index.js"
import { invert } from "../history/invert.js"
import { land } from "../history/land.js"
import { linesBack, lostEnds, mayHoldLineEnds } from "../history/lost-ends.js"
import { measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { person, step } from "../testing/line-end-fixtures.js"
import { starts } from "../testing/start-rules.js"

type Nodes = ReadonlyMap<NodeId, Node>

function scanUnder(nodes: Nodes, roots: ReadonlySet<NodeId>, id: NodeId): boolean {
  for (let at = nodes.get(id), hops = 0; at !== undefined && hops <= nodes.size; hops += 1) {
    if (roots.has(at.id)) return true
    const parent = at.type === "deck" ? undefined : parentOf(at)
    at = parent == null ? undefined : nodes.get(parent.id)
  }
  return false
}

const rootsOf = (writes: readonly Write[], keep: (id: NodeId) => boolean) =>
  new Set(writes.flatMap((write) => (write.prop === "parent" && keep(write.node) ? [write.node] : [])))

function scanLost(before: Nodes, after: Nodes, writes: readonly Write[]) {
  const roots = rootsOf(writes, (id) => onDeck(before, id) && !onDeck(after, id))
  const leaving = (id: NodeId) => !onDeck(after, id) && scanUnder(before, roots, id)
  const lost = []
  for (const line of after.values()) {
    const now = propOf(line, "geometry")
    const was = propOf(before.get(line.id), "geometry")
    if (now?.kind !== "line" || was?.kind !== "line") continue
    const gone = (from: End, to: End) =>
      "node" in to && "node" in from && to.node === from.node && leaving(to.node) ? to.node : null
    const [start, end] = [gone(was.start, now.start), gone(was.end, now.end)]
    if ((start !== null || end !== null) && onDeck(before, line.id) && onDeck(after, line.id))
      lost.push({ line: line.id, start, end })
  }
  return lost
}

function scanBack(before: Nodes, after: Nodes, writes: readonly Write[]) {
  const roots = rootsOf(writes, (id) => before.has(id) && !onDeck(before, id) && onDeck(after, id))
  return [...after.values()]
    .filter((node) => propOf(node, "geometry")?.kind === "line" && roots.size > 0 && scanUnder(after, roots, node.id))
    .map((node) => node.id)
}

const sorted = <T extends { line: NodeId } | NodeId>(list: readonly T[]) =>
  [...list].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))

const shapeNames = ["a", "b", "c", "d", "e", "f"]
const lineNames = ["l0", "l1", "l2", "l3"]
const frameNames = ["g", "h"]

function connectorsDeck(ends: readonly (readonly [number, number])[]) {
  const free = (x: number) => ({ x, y: 10 })
  const line = (name: string, at: number): TreeNode => ({
    type: "shape",
    name,
    props: {
      box: spot(10 * at, 10, 40, 40),
      geometry: { kind: "line", start: free(0), end: free(40), route: "straight", arrows: ["none", "none"] },
    },
  })
  const shape = (name: string, at: number): TreeNode => ({
    type: "shape",
    name,
    props: { box: spot(60 * at, 200, 50, 50) },
  })
  const grown = doomFromTree({
    theme: plainTheme,
    slides: [
      {
        children: [
          shape("a", 0),
          {
            type: "frame",
            name: "g",
            props: { box: spot(300, 0, 300, 300) },
            children: [shape("b", 1), line("l0", 0)],
          },
          line("l1", 1),
        ],
      },
      {
        children: [
          shape("c", 2),
          { type: "frame", name: "h", props: { box: spot(0, 0, 400, 300) }, children: [shape("d", 3), shape("e", 4)] },
          shape("f", 5),
          line("l2", 2),
          line("l3", 3),
        ],
      },
    ],
  })
  const attach = lineNames.map((name, at): Write => {
    const [from, to] = ends[at]!
    const node = (shape: number) => grown.ids[shapeNames[shape]!]!
    return {
      node: grown.ids[name]!,
      prop: "geometry",
      value: {
        kind: "line",
        start: { node: node(from), site: "r" },
        end: { node: node((from + 1 + (to % 5)) % 6), site: "l" },
        route: "straight",
        arrows: ["none", "none"],
      },
    }
  })
  return { ...grown, doom: step(grown.doom, "attach", attach).after }
}

const all = [...shapeNames, ...lineNames, ...frameNames]
const steps = fc.array(
  fc.oneof(
    fc.record({ kind: fc.constant("delete" as const), node: fc.nat(all.length - 1), also: fc.nat(all.length) }),
    fc.record({ kind: fc.constant("move" as const), node: fc.nat(all.length - 1), into: fc.nat(3) }),
    fc.record({ kind: fc.constant("attach" as const), line: fc.nat(3), shape: fc.nat(5) }),
    fc.record({ kind: fc.constant("undo" as const) }),
  ),
  { minLength: 1, maxLength: 8 },
)

it("finds the same lost and returning line ends as a scan of every layer, along random histories with connectors", () => {
  fc.assert(
    fc.property(fc.array(fc.tuple(fc.nat(5), fc.nat(5)), { minLength: 4, maxLength: 4 }), steps, (ends, plan) => {
      const grown = connectorsDeck(ends)
      const id = (name: string) => grown.ids[name]!
      const containers = [grown.slides[0]!, grown.slides[1]!, id("g"), id("h")]
      let doom: Doom = grown.doom
      const history: { before: Doom; after: Doom; edit: Landed }[] = []
      for (const [at, each] of plan.entries()) {
        const writes: Write[] = []
        if (each.kind === "delete") {
          writes.push({ node: id(all[each.node]!), prop: "parent", value: null })
          if (each.also < all.length && each.also !== each.node)
            writes.push({ node: id(all[each.also]!), prop: "parent", value: null })
        } else if (each.kind === "move") {
          const into = containers[each.into]!
          const last = doom.children.get(into)?.at(-1)
          const after = last === undefined ? null : (parentOf(doom.nodes.get(last))?.at ?? null)
          writes.push({
            node: id(all[each.node]!),
            prop: "parent",
            value: { id: into, at: orderKeyBetween(after, null) },
          })
        } else if (each.kind === "attach") {
          const line = propOf(doom.nodes.get(id(lineNames[each.line]!)), "geometry")
          if (line?.kind !== "line") continue
          const end = { node: id(shapeNames[each.shape]!), site: "t" as const }
          if ("node" in line.start && line.start.node === end.node) continue
          writes.push({ node: id(lineNames[each.line]!), prop: "geometry", value: { ...line, end } })
        } else {
          const last = history.pop()
          if (last === undefined) continue
          writes.push(...invert(last.before, last.after, last.edit))
        }
        if (writes.length === 0) continue
        const trial = applyBeforeFreeing(doom, { once: `t${at}`, author: person, writes, rev: rev(doom.rev + 1) })
        if (!isRefusal(trial)) {
          expect(sorted(lostEnds(doom, trial.nodes, writes))).toEqual(sorted(scanLost(doom.nodes, trial.nodes, writes)))
          expect(sorted(linesBack(doom.nodes, trial, writes))).toEqual(
            sorted(scanBack(doom.nodes, trial.nodes, writes)),
          )
          if (!mayHoldLineEnds(doom, writes)) {
            expect(scanLost(doom.nodes, trial.nodes, writes)).toEqual([])
            const dead = (end: End) => "node" in end && !onDeck(trial.nodes, end.node)
            for (const write of writes) {
              const line = propOf(trial.nodes.get(write.node), "geometry")
              if (line?.kind === "line" && onDeck(trial.nodes, write.node))
                expect(dead(line.start) || dead(line.end)).toBe(false)
            }
          }
        }
        const landing = land(doom, writes, { author: person, once: `s${at}`, measure, starts })
        if (isRefusal(landing)) continue
        history.push({ before: doom, after: landing.after, edit: { ...landing.edit, rev: landing.after.rev } })
        doom = landing.after
      }
    }),
    { numRuns: 300 },
  )
})
