import * as doom from "@airdesign/doom"
import { BlockPropertyError, keptDrawing, rebuildOf, redrawBlocks, waitingMeshesOf } from "@airdesign/taste"
import { designCopy } from "@/copy/design-copy"
import { drawingOf } from "@/editing/figure-draws"
import { type FigurePose, type LiveFigure, afterPaint, isStudio, loadFigures, poseProps } from "@/editing/figure-turn"
import { intentWrites } from "./editor-intents"
import { tellRefusal } from "./refusal-told"
import { storePictures, storedWrites } from "./stored-pictures"
import type { EditorClient } from "./use-deck"

type Origin = doom.Props["origin"]
type Client = Pick<EditorClient, "deck" | "view" | "push" | "subscribe">

export function figureWrites(view: doom.Doom, mint: () => doom.NodeId, block: doom.NodeId, pose: FigurePose) {
  const node = view.nodes.get(block)
  const origin = doom.propOf(node, "origin")
  const box = doom.propOf(node, "box")
  if (origin === undefined || box === undefined) return null
  try {
    const { base, next } = rebuildOf(origin, poseProps(pose, origin.props), {
      ...doom.deckOf(view),
      room: { w: box.w, h: box.h },
    })
    return intentWrites(view, [{ op: "rebuild", target: block, base, next }], { mint })
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    tellRefusal(waitingMeshesOf(origin.props).length > 0 ? designCopy.figureWaiting : designCopy.figureRefused)
    return null
  }
}

const marks: readonly doom.Paint[] = [
  { kind: "solid", color: { var: "accent1" }, opacity: 0, visible: false },
  { kind: "solid", color: { var: "accent2" }, opacity: 0, visible: false },
]

const waits = (paint: doom.Paint) => marks.some((mark) => doom.sameValue(paint, mark))

const pictureOf = (view: doom.Doom, block: doom.NodeId) =>
  doom.descendantsOf(view, block).find((node) => doom.propOf(node, "name") === "Model")

function waitingFor(view: doom.Doom, block: doom.NodeId): Origin | undefined {
  const origin = doom.propOf(view.nodes.get(block), "origin")
  if (origin === undefined) return undefined
  const fills = doom.propOf(pictureOf(view, block), "fills")
  return typeof fills === "object" && fills.some(waits) ? origin : undefined
}

const posed = (origin: Origin, pose: FigurePose): Origin => ({
  ...origin,
  props: { ...origin.props, ...poseProps(pose, origin.props) },
})

const based = (view: doom.Doom, node: doom.NodeId, prop: doom.WriteKey, value: unknown): doom.Write => {
  const base = view.revs.get(node)?.get(prop)
  return { node, prop, value, ...(base === undefined ? {} : { base }) } as doom.Write
}

function turnWrites(view: doom.Doom, block: doom.NodeId, origin: Origin, pose: FigurePose): readonly doom.Write[] {
  const picture = pictureOf(view, block)
  const fills = doom.propOf(picture, "fills")
  const held = picture === undefined || doom.handOf(picture).fills === true || typeof fills !== "object"
  const mark = marks.find((each) => !fills?.some((paint) => doom.sameValue(paint, each)))!
  return [
    based(view, block, "origin", posed(origin, pose)),
    ...(held ? [] : [based(view, picture.id, "fills", [...fills.filter((paint) => !waits(paint)), mark])]),
  ]
}

const prints = new Map<string, Promise<unknown>>()

function printOf(origin: Origin): Promise<unknown> {
  const key = JSON.stringify(origin)
  const drawn = prints.get(key) ?? drawingOf(origin, "print")
  if (!prints.has(key) && prints.size >= 8) prints.delete(prints.keys().next().value!)
  prints.set(key, drawn)
  return drawn
}

const mine = new Set<string>()

function lastWriterOf(view: doom.Doom, cells: readonly (readonly [doom.NodeId | undefined, doom.WriteKey])[]) {
  const revs = cells.map(([node, prop]) => (node === undefined ? undefined : view.revs.get(node)?.get(prop)) ?? 0)
  const last = Math.max(...revs)
  for (const [once, at] of view.onces) if (at === last) return once
  return undefined
}

function settling(client: Client, block: doom.NodeId, origin: Origin, print: unknown, opened: boolean) {
  const view = client.view()
  const wanted = waitingFor(view, block)
  if (print === undefined || wanted === undefined || !doom.sameValue(wanted, origin)) return undefined
  const marked = lastWriterOf(view, [
    [pictureOf(view, block)?.id, "fills"],
    [block, "origin"],
  ])
  if (!opened && (marked === undefined || !mine.has(marked))) return undefined
  keptDrawing(origin, print)
  const writes = redrawBlocks(view, [block])
  return doom.isRefusal(writes) || writes.length === 0 ? undefined : { view, writes }
}

async function settle(client: Client, ...turn: [doom.NodeId, Origin, unknown, boolean]) {
  const drawn = settling(client, ...turn)
  if (drawn === undefined) return
  await storePictures(client.deck, drawn.writes)
  const settled = settling(client, ...turn)
  if (settled === undefined) return
  const { view } = settled
  const writes = storedWrites(client.deck, view, settled.writes)
  const follows = lastWriterOf(view, [[turn[0], "origin"]])
  const pushed = client.push(writes, follows === undefined ? {} : { follows })
  if (pushed.ok && "once" in pushed) mine.add(pushed.once)
}

const nextTask = () => new Promise<void>((done) => setTimeout(done))

function finish(client: Client, block: doom.NodeId, origin: Origin, opened = false): Promise<void> {
  return Promise.all([printOf(origin), loadFigures()])
    .then(async ([print, loaded]) => {
      await nextTask()
      if (loaded) await settle(client, block, origin, print, opened)
    })
    .catch(() => undefined)
}

function shownUntilDrawn(client: Client, block: doom.NodeId, origin: Origin, live: LiveFigure) {
  let open = true
  const end = () => {
    if (!open) return
    open = false
    unheard()
    afterPaint(live.end)
  }
  const unheard = client.subscribe(() => {
    if (!doom.sameValue(doom.propOf(client.view().nodes.get(block), "origin"), origin)) end()
    else if (waitingFor(client.view(), block) === undefined) end()
  })
  return end
}

export function writeTurn(client: EditorClient, block: doom.NodeId, pose: FigurePose, live: LiveFigure | null) {
  live?.draw(pose)
  const view = client.view()
  const origin = doom.propOf(view.nodes.get(block), "origin")
  if (origin === undefined || !isStudio(origin)) {
    const made = figureWrites(view, client.mint, block, pose)
    if (made !== null) client.push(made.writes)
    if (live !== null) afterPaint(live.end)
    return
  }
  if (waitingMeshesOf(origin.props).length > 0) {
    tellRefusal(designCopy.figureWaiting)
    if (live !== null) afterPaint(live.end)
    return
  }
  const end = live === null ? () => {} : shownUntilDrawn(client, block, posed(origin, pose), live)
  const pushed = client.push(turnWrites(view, block, origin, pose))
  const turned = waitingFor(client.view(), block)
  if (!pushed.ok || "unchanged" in pushed || turned === undefined) {
    end()
    return
  }
  mine.add(pushed.once)
  void finish(client, block, turned).then(end)
}

export function finishFigures(client: Client, turned?: { readonly before: doom.Doom; readonly once: string }): void {
  if (turned !== undefined) mine.add(turned.once)
  const view = client.view()
  for (const node of view.nodes.values()) {
    const origin = waitingFor(view, node.id)
    if (origin === undefined) continue
    if (turned !== undefined && doom.sameValue(doom.propOf(turned.before.nodes.get(node.id), "origin"), origin))
      continue
    void finish(client, node.id, origin, turned === undefined)
  }
}
