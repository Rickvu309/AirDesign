import type { Intent } from "./intent-read.js"
import { type Draft, type Values, Stop, fitKind, living, put, stop } from "./intent-draft.js"
import { kindOf } from "../model/index.js"
import type { NodeKind } from "../model/index.js"
import { insertLinkedRun } from "../model/index.js"
import { askedArrow, labelOfLook, layoutOf, surfaceOf, textOfLook } from "./intent-look.js"
import { type TableGeometry, inKindTable, kindGeometry, kindRecord, ownsArt } from "../model/index.js"
import { sourceBoxes } from "./intent-boxes.js"
import { needsTheme } from "./intent-effects.js"
import { laneOf, lineEnds } from "./intent-line-ends.js"
import { defaultsOf, themeOf } from "./intent-place.js"
import { notesText } from "../model/index.js"
import { resizedBy } from "./intent-resize.js"
import { bakeLayout, groupWrites, isGroup } from "../layout/index.js"
import { measureWith } from "../layout/index.js"
import { type NodeId, readNodeId } from "../model/index.js"
import { type Box, zeroBox } from "../model/index.js"
import type { Geometry, Point } from "../model/index.js"
import type { Doom, Node } from "../model/index.js"
import { descendantsOf, isLive, propOf, slideOf, slidesOf } from "../model/index.js"
import type { Refusal } from "../model/index.js"

type SetIntent = Extract<Intent, { op: "update" }>
type Line = Extract<Geometry, { kind: "line" }>

const estimate = measureWith({})

const roleTarget = /^(\*|[a-z0-9]{1,16}:[0-9]{1,12})\.(title|subtitle|body)$/

export function resolveRoleTarget(
  doom: Doom,
  target: unknown,
): Node | Refusal | { readonly slide: NodeId; readonly missingRole: string } | undefined {
  const match = typeof target === "string" ? roleTarget.exec(target) : null
  if (match === null) return undefined
  const slideId = readNodeId(match[1])
  if (slideId === undefined) return { refused: "shape", field: "target", fault: "form", expect: { code: "slide-role" } }
  const slide = doom.nodes.get(slideId)
  if (!isLive(slide)) return { refused: "missing", field: "target", node: slideId }
  if (slide.type !== "slide")
    return { refused: "shape", field: "target", node: slideId, fault: "form", expect: { code: "slide-role" } }
  const role = match[2]!
  return (
    descendantsOf(doom, slideId).find((node) => node.type === "shape" && propOf(node, "role") === role) ?? {
      slide: slideId,
      missingRole: role,
    }
  )
}

export function targetNode(draft: Draft, target: string): Node {
  const resolved = resolveRoleTarget(draft.doom, target)
  if (resolved === undefined)
    return living(draft, readNodeId(target) ?? stop("shape", undefined, "target", "form", { code: "target" }), "target")
  if ("missingRole" in resolved) stop("missing", resolved.slide, "target")
  if ("refused" in resolved) throw new Stop(resolved)
  return resolved
}

function setEverySlide(draft: Draft, intent: SetIntent, role: string): void {
  const slides = slidesOf(draft.doom).filter((slide) =>
    descendantsOf(draft.doom, slide.id).some((node) => propOf(node, "role") === role),
  )
  if (slides.length === 0) stop("missing", undefined, "target")
  for (const slide of slides) compileSet(draft, { ...intent, target: `${slide.id}.${role}` })
}

function kindUpdate({ kind, ...stored }: TableGeometry, intent: SetIntent) {
  return kindRecord(kind).update(stored, intent)
}

type Ends = { readonly start: Point; readonly end: Point }

function freeEnds({ start, end }: Line): Ends | undefined {
  return "x" in start && "x" in end ? { start, end } : undefined
}

function boxedEnds({ start, end }: Ends, asked: NonNullable<SetIntent["box"]>): Ends {
  const left = Math.min(start.x, end.x)
  const top = Math.min(start.y, end.y)
  const box = { x: left, y: top, w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y), ...asked }
  const backX = end.x < start.x
  const backY = end.y < start.y
  return {
    start: { x: backX ? box.x + box.w : box.x, y: backY ? box.y + box.h : box.y },
    end: { x: backX ? box.x : box.x + box.w, y: backY ? box.y : box.y + box.h },
  }
}

function geometryOf(draft: Draft, node: Node, intent: SetIntent): Geometry | undefined {
  const geometry = propOf(node, "geometry")
  if (inKindTable(geometry)) {
    const shape = kindUpdate(geometry, intent).geometry
    if (shape === undefined) return undefined
    return (
      kindGeometry(geometry.kind, shape) ??
      stop("shape", node.id, "kind", "form", { code: "one-of", options: [geometry.kind] })
    )
  }
  if (geometry?.kind === "path" && (intent.d !== undefined || intent.fillStroke !== undefined)) {
    return {
      ...geometry,
      ...(intent.d === undefined ? {} : { d: intent.d }),
      ...(intent.fillStroke === undefined ? {} : { fillStroke: intent.fillStroke }),
    }
  }
  if (geometry?.kind !== "line") return undefined
  const lined = (["startArrow", "arrow", "from", "to", "route", "lane", "labelAt", "gap"] as const).some(
    (field) => intent[field] !== undefined,
  )
  const free = freeEnds(geometry)
  const moved = intent.box === undefined || free === undefined ? undefined : boxedEnds(free, intent.box)
  if (!lined && moved === undefined) return undefined
  const placed = moved === undefined ? geometry : { ...geometry, ...moved }
  const ends = lineEnds(draft, { self: node.id, slide: slideOf(draft.doom, node.id) }, placed, intent)
  return {
    ...placed,
    ...ends,
    ...(intent.route === undefined ? {} : { route: intent.route }),
    arrows: [intent.startArrow ?? geometry.arrows[0], askedArrow(intent.arrow, geometry.arrows[1])],
    ...(intent.lane === undefined ? {} : { channels: laneOf(ends.start, ends.end, intent.lane) }),
    ...(intent.labelAt === undefined ? {} : { labelAt: intent.labelAt }),
    ...(intent.gap === undefined ? {} : { gap: intent.gap }),
  }
}

function kindLook(node: Node, intent: SetIntent): SetIntent {
  const geometry = propOf(node, "geometry")
  if (!inKindTable(geometry)) return intent
  const look = kindUpdate(geometry, intent).look
  return look === undefined ? intent : { ...intent, ...look }
}

function resizeGroup(draft: Draft, node: Node, asked: NonNullable<SetIntent["box"]>, values: Values): void {
  const boxes = sourceBoxes(draft, [node.id])
  const { x, y, w, h } = { ...(boxes?.get(node.id) ?? zeroBox), ...asked }
  const { rotation, flipH, flipV } = values.box ?? zeroBox
  const to = { center: { x: x + w / 2, y: y + h / 2 }, w, h, rotation }
  const [own, ...inside] = groupWrites(draft.doom, (id) => boxes?.get(id), node, to, {
    keepRatio: false,
    anchor: { x: -1, y: -1 },
  })
  put(draft, node.id, { ...values, ...(own === undefined ? {} : { box: { ...(own.value as Box), flipH, flipV } }) })
  draft.writes.push(...inside)
}

export function compileSet(draft: Draft, given: SetIntent): void {
  if (given.insert !== undefined && given.target.startsWith("*."))
    stop("shape", undefined, "insert", "needs", { code: "needs-text" })
  if (given.target.startsWith("*.")) return setEverySlide(draft, given, given.target.slice(2))
  const node = targetNode(draft, given.target)
  const asked = kindLook(node, given)
  const intent = asked.resize === undefined ? asked : { ...asked, box: asked.box ?? {} }
  if (node.type !== "slide" && node.type !== "frame" && node.type !== "shape")
    stop("shape", node.id, "target", "form", { code: "copyable-node" })
  fitKind("update", kindOf(node) as NodeKind, intent, node.id)
  if (intent.detach === true) {
    if (propOf(node, "origin") === undefined) stop("shape", node.id, "target", "form", { code: "block-root" })
    draft.writes.push({ node: node.id, prop: "origin", value: null })
  }
  if (intent.crop !== undefined && intent.fit !== undefined && intent.fit !== "crop")
    stop("shape", node.id, "crop", "form", { code: "crop-fit" })
  if (intent.link !== undefined && propOf(node, "text") === undefined)
    stop("shape", node.id, "link", "needs", { code: "needs-text" })
  const measured = intent.resize === undefined ? undefined : sourceBoxes(draft, [node.id])?.get(node.id)
  const now = {
    fills: propOf(node, "fills"),
    stroke: propOf(node, "stroke"),
    box: measured ?? draft.reading.boxes?.get(node.id) ?? propOf(node, "box"),
    layout: propOf(node, "layout"),
    text: propOf(node, "text"),
    effects: propOf(node, "effects"),
    sizing: propOf(node, "sizing"),
    geometry: propOf(node, "geometry"),
  }
  const { geometry } = now
  const stroked = geometry?.kind === "line" || geometry?.kind === "path" || ownsArt(geometry) ? "center" : "inside"
  const current = now.text
  if (intent.insert !== undefined && intent.text !== undefined)
    stop("shape", node.id, "insert", "form", { code: "insert-or-text" })
  if (intent.insert !== undefined && current === undefined)
    stop("shape", node.id, "insert", "needs", { code: "needs-text" })
  const held =
    intent.insert === undefined || current === undefined
      ? current
      : insertLinkedRun(current, intent.insert.at, intent.insert.text, intent.insert.link)
  const wordless = (["padding", "resize"] as const).find((field) => intent[field] !== undefined)
  if (node.type === "shape" && wordless !== undefined && held === undefined && intent.text === undefined)
    stop("shape", node.id, wordless, "needs", { code: "needs-text" })
  const worded =
    node.type !== "shape"
      ? undefined
      : geometry?.kind === "line"
        ? labelOfLook(intent, held, themeOf(draft))
        : textOfLook(intent, held, "body", themeOf(draft))
  const written = worded ?? (intent.insert === undefined ? undefined : held)
  const text =
    (intent.resize === undefined ? resizedBy(written ?? now.text, intent.box, now.box) : undefined) ?? written
  const layout = node.type === "frame" ? layoutOf(intent, now.layout, defaultsOf(draft).gap, node.id) : undefined
  const laid = (["layout", "columns", "rows", "wrap", "gap", "padding", "align"] as const).find(
    (field) => node.type === "frame" && intent[field] !== undefined,
  )
  if (laid !== undefined && layout === undefined) stop("shape", node.id, laid, "needs", { code: "needs-layout" })
  const shaped = geometryOf(draft, node, intent)
  const values: Values = {
    ...surfaceOf(intent, defaultsOf(draft), now, stroked, needsTheme(intent) ? themeOf(draft) : undefined),
    ...(text === undefined ? {} : { text }),
    ...(layout === undefined ? {} : { layout }),
    ...(shaped === undefined ? {} : { geometry: shaped }),
    ...(intent.notes === undefined ? {} : { notes: notesText(intent.notes) }),
    ...(intent.skipped === undefined ? {} : { skipped: intent.skipped }),
    ...(intent.transition === undefined ? {} : { transition: intent.transition }),
  }
  if (layout?.mode === "none" && now.layout !== undefined && now.layout.mode !== "none")
    draft.writes.push(
      ...(draft.reading.bake?.(node.id) ?? bakeLayout(draft.doom, node.id, draft.reading.measure ?? estimate)).filter(
        (write) => write.node !== node.id || !(write.prop in values),
      ),
    )
  const scales = intent.box !== undefined && intent.layout === undefined && intent.sizing === undefined && isGroup(node)
  if (scales) resizeGroup(draft, node, intent.box, values)
  else put(draft, node.id, values)
  if (intent.link === "none") draft.writes.push({ node: node.id, prop: "link", value: null })
  if (intent.cell === "none") draft.writes.push({ node: node.id, prop: "cell", value: null })
}
