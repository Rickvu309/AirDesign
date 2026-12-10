import * as doom from "@airdesign/doom"
import {
  block,
  fitMeasure,
  formats,
  placementRules,
  problemRules,
  refitBlocks,
  startRules,
  styles,
  variablesOf,
} from "@airdesign/taste"
import { describe, expect, it } from "vitest"
import type { Preview } from "./canvas-gestures/index"
import { geometryOf } from "@/editing/slide-geometry"
import { paint, spot } from "./testing/doom-fixtures"
import { inJsdom, mounted, pointed } from "./testing/pointer-harness"

inJsdom()

const [theme, size] = [styles.find(({ id }) => id === "house")!.theme, formats[0]!.size]
const stacked = {
  periods: ["2022", "2023", "2024", "2025", "2026E"],
  parts: [
    ["Delivery", [80, 140, 210, 290, 370]],
    ["Dine-in", [520, 560, 590, 610, 630]],
    ["Takeaway", [210, 230, 240, 250, 260]],
    ["Wholesale and internationalisation partnerships", [40, 50, 60, 70, 85]],
  ],
  source: "Finance team",
}
let minted = 0
let edits = 0
const person: doom.Author = { kind: "person", id: "drag" }

function landed(fold: doom.Doom, writes: readonly doom.Write[]) {
  return doom.land(fold, writes, {
    author: person,
    once: `drag-${String((edits += 1))}`,
    measure: fitMeasure,
    starts: startRules,
    variables: variablesOf,
    refit: refitBlocks,
  })
}

function placed(name: string, props: object = {}, others: readonly doom.TreeNode[] = []) {
  const empty = doom.doomFromTree({ theme, size, slides: [{ children: others }] }).doom
  const slide = doom.slidesOf(empty)[0]!.id
  const made = doom.intentWrites(
    empty,
    [{ op: "paste", parent: slide, piece: block(name, props, { theme, size }), box: { x: 120, y: 160 } }],
    { mint: () => doom.nodeId(`d:${String((minted += 1))}`), placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  const fold = landed(empty, made.writes)
  if (doom.isRefusal(fold)) throw new Error(JSON.stringify(fold))
  const [root, ...rest] = doom
    .childrenOf(fold.after, slide)
    .map(({ id }) => id)
    .sort(
      (a, b) =>
        Number(doom.propOf(fold.after.nodes.get(a), "origin") === undefined) -
        Number(doom.propOf(fold.after.nodes.get(b), "origin") === undefined),
    )
  return { view: fold.after, slide, root: root!, ids: [root!, ...rest] }
}

type Drag = {
  readonly grip: string
  readonly to: (box: doom.Props["box"]) => { readonly x: number; readonly y: number }
  readonly keys?: { readonly shiftKey?: boolean; readonly altKey?: boolean }
  readonly stop?: { readonly w: number }
  readonly frames?: number
  readonly steps?: number
}

const pointOf = (box: doom.Props["box"], grip: string) => ({
  x: grip.includes("left") ? box.x : grip.includes("right") ? box.x + box.w : box.x + box.w / 2,
  y: grip.includes("top") ? box.y : grip.includes("bottom") ? box.y + box.h : box.y + box.h / 2,
})

function around(view: doom.Doom, ids: readonly doom.NodeId[]): doom.Props["box"] {
  const boxes = ids.map((id) => doom.propOf(view.nodes.get(id), "box")!)
  const [left, top] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  const right = Math.max(...boxes.map((b) => b.x + b.w))
  const bottom = Math.max(...boxes.map((b) => b.y + b.h))
  return { ...boxes[0]!, x: left, y: top, w: right - left, h: bottom - top }
}

async function dragged(start: ReturnType<typeof placed>, drag: Drag, ids: readonly doom.NodeId[] = [start.root]) {
  const { view, slide } = start
  const box = around(view, ids)
  const geometry = geometryOf(doom.resolveSlide(view, slide, fitMeasure))
  const shown: (Preview | null)[] = []
  const pushed: (readonly doom.Write[])[] = []
  const { pointer, stage, flush, unmount } = await mounted({
    built: { view, geometry, measure: fitMeasure, slides: [slide] },
    selection: { ids, inside: null },
    onPreview: (preview) => shown.push(preview),
    onPush: (writes) => pushed.push(writes),
  })
  try {
    const handle = document.createElement("div")
    handle.setAttribute("data-grip", drag.grip)
    stage.append(handle)
    const from = pointOf(box, drag.grip)
    const to = drag.to(box)
    const press = (x: number, y: number, buttons: number) => ({ ...pointed(x, y, handle, buttons), ...drag.keys })
    pointer.down(press(from.x, from.y, 1))
    const count = drag.steps ?? (drag.frames === undefined ? 4 : 1)
    for (const step of Array.from({ length: count }, (_, at) => (at + 1) / count)) {
      pointer.move(press(from.x + (to.x - from.x) * step, from.y + (to.y - from.y) * step, 1))
      flush()
    }
    for (let rest = 0; rest < (drag.frames ?? 60); rest += 1) flush()
    const last = shown.findLast((preview) => preview !== null) ?? null
    pointer.up(press(to.x, to.y, 0))
    return { box, last, shown, pushed: pushed.flat() }
  } finally {
    await unmount()
  }
}

const boxIn = (writes: readonly doom.Write[] | undefined, root: doom.NodeId) =>
  writes?.find((write) => write.node === root && write.prop === "box")?.value as doom.Props["box"] | undefined

const labelOf = (box: { readonly w: number; readonly h: number }) => `${String(box.w)} × ${String(box.h)}`

function problemsOf(view: doom.Doom, slide: doom.NodeId) {
  return doom
    .layoutProblems(view, [slide], fitMeasure, problemRules)
    .filter((problem) => problem.code !== "off-slide")
    .map((problem) => problem.code)
}

function heldAtStop(start: ReturnType<typeof placed>, drag: Drag) {
  it(`shows the stop while dragging, and lands what it showed (${drag.grip}${drag.keys === undefined ? "" : ` ${Object.keys(drag.keys).join(" ")}`})`, async () => {
    const { last, pushed, box } = await dragged(start, drag)
    const outcome = landed(start.view, pushed)
    if (doom.isRefusal(outcome)) throw new Error(JSON.stringify(outcome))
    const stop = doom.propOf(outcome.after.nodes.get(start.root), "box")!
    expect(stop.w * stop.h).toBeLessThan(box.w * box.h)
    expect(boxIn(last?.writes, start.root)).toMatchObject({ x: stop.x, y: stop.y, w: stop.w, h: stop.h })
    expect(last?.label).toBe(labelOf(stop))
    if (drag.stop !== undefined) expect(stop).toMatchObject(drag.stop)
    const during = doom.viewOf(start.view, [{ once: "shown", author: person, writes: last!.writes }])
    expect(problemsOf(during, start.slide)).toEqual([])
  }, 30_000)
}

describe("a block dragged below the size its content fits", () => {
  const column = placed("stacked-column", stacked)
  heldAtStop(column, {
    grip: "right",
    to: (box) => ({ x: box.x + Math.round(box.w * 0.6), y: box.y }),
    stop: { w: 868 },
  })
  heldAtStop(column, { grip: "left", to: (box) => ({ x: box.x + Math.round(box.w * 0.4), y: box.y }) })
  heldAtStop(column, {
    grip: "right",
    to: (box) => ({ x: box.x + Math.round(box.w * 0.8), y: box.y }),
    keys: { altKey: true },
  })
  const bump = placed("bump-chart")
  heldAtStop(bump, { grip: "bottom", to: (box) => ({ x: box.x, y: box.y + Math.round(box.h * 0.4) }) })
  heldAtStop(bump, {
    grip: "bottom-right",
    to: (box) => ({ x: box.x + Math.round(box.w * 0.6), y: box.y + Math.round(box.h * 0.6) }),
  })
  heldAtStop(bump, {
    grip: "bottom-right",
    to: (box) => ({ x: box.x + Math.round(box.w * 0.6), y: box.y + Math.round(box.h * 0.6) }),
    keys: { shiftKey: true },
  })

  const bar = placed("composition-bar")
  heldAtStop(bar, {
    grip: "bottom-right",
    to: (box) => ({ x: box.x + Math.round(box.w * 0.4), y: box.y + Math.round(box.h * 0.4) }),
    keys: { shiftKey: true },
  })

  it("keeps a corner drag's outline from bouncing back while the search settles", async () => {
    const { shown } = await dragged(placed("bar"), {
      grip: "bottom-right",
      to: (box) => ({ x: box.x + Math.round(box.w * 0.4), y: box.y + Math.round(box.h * 0.4) }),
      steps: 30,
      frames: 0,
    })
    const heights = shown.flatMap((preview) => (preview === null ? [] : [Number(preview.label?.split(" × ")[1])]))
    const bounces = heights.filter(
      (h, at) => at > 0 && at < heights.length - 1 && h > heights[at - 1]! + 4 && heights[at + 1]! < h - 4,
    )
    expect(bounces).toEqual([])
  }, 30_000)

  it("holds the handle where it is when the block cannot shrink, and is refused once on release", async () => {
    const first = await dragged(column, {
      grip: "right",
      to: (box) => ({ x: box.x + Math.round(box.w * 0.5), y: box.y }),
    })
    const stopped = landed(column.view, first.pushed)
    if (doom.isRefusal(stopped)) throw new Error(JSON.stringify(stopped))
    const atStop = { ...column, view: stopped.after }
    const { last, pushed, box } = await dragged(atStop, {
      grip: "right",
      to: (at) => ({ x: at.x + Math.round(at.w * 0.7), y: at.y }),
    })
    expect(boxIn(last?.writes, column.root)).toMatchObject({ w: box.w, h: box.h })
    expect(last?.label).toBe(labelOf(box))
    expect(landed(atStop.view, pushed)).toMatchObject({ refused: "shape", expect: { code: "content-room" } })
  }, 30_000)

  it("lands nothing when released before the search leaves the start box, as the outline showed", async () => {
    const { last, pushed, box } = await dragged(column, {
      grip: "right",
      to: (at) => ({ x: at.x + Math.round(at.w * 0.6), y: at.y }),
      frames: 0,
    })
    expect(boxIn(last?.writes, column.root)).toMatchObject({ w: box.w, h: box.h })
    const outcome = landed(column.view, pushed)
    if (doom.isRefusal(outcome)) throw new Error(JSON.stringify(outcome))
    expect(outcome.edit.writes).toEqual([])
  }, 30_000)

  it("holds a block whose stored height has a fraction at its stop, and lands what it showed", async () => {
    const path = placed("request-path")
    const { last, pushed, box } = await dragged(path, {
      grip: "bottom",
      to: (at) => ({ x: at.x, y: at.y + Math.round(at.h * 0.6) }),
    })
    expect(box.h % 1).not.toBe(0)
    const outcome = landed(path.view, pushed)
    if (doom.isRefusal(outcome)) throw new Error(JSON.stringify(outcome))
    const stop = doom.propOf(outcome.after.nodes.get(path.root), "box")!
    expect(stop).toMatchObject({ w: box.w, h: Math.round(box.h) })
    expect(boxIn(last?.writes, path.root)).toMatchObject({ x: stop.x, y: stop.y, w: stop.w, h: stop.h })
    expect(last?.label).toBe(labelOf(stop))
  }, 30_000)

  it("holds the block at its stop in a selection with a shape, and lets the shape take the asked size", async () => {
    const pair = placed("stacked-column", stacked, [
      { type: "shape", props: { box: spot(120, 900, 600, 80), fills: paint } },
    ])
    const [block, shape] = pair.ids as [doom.NodeId, doom.NodeId]
    const { last, pushed, box } = await dragged(
      pair,
      { grip: "right", to: (at) => ({ x: at.x + Math.round(at.w * 0.5), y: at.y }) },
      pair.ids,
    )
    const outcome = landed(pair.view, pushed)
    if (doom.isRefusal(outcome)) throw new Error(JSON.stringify(outcome))
    const stop = doom.propOf(outcome.after.nodes.get(block), "box")!
    expect(boxIn(last?.writes, block)).toMatchObject({ w: stop.w })
    expect(stop.w).toBeGreaterThan(Math.round(box.w * 0.5))
    expect(boxIn(last?.writes, shape)).toMatchObject({ w: 300 })
    expect(doom.propOf(outcome.after.nodes.get(shape), "box")).toMatchObject({ w: 300 })
  }, 30_000)
})
