import type { Intent, IntentLook } from "./intent-read.js"
import type { LayerKind } from "../model/index.js"
import { type TableKind, inKindTable, kindGeometry, kindRecord } from "../model/index.js"
import { shapeGeometry } from "../layout/index.js"
import { type Draft, create, fitKind, living, put, stop } from "./intent-draft.js"
import {
  askedArrow,
  imageOf,
  labelOfLook,
  layoutOf,
  placedText,
  shapeOf,
  sidesOf,
  solid,
  surfaceOf,
  textOfLook,
  turnOf,
  type Now,
} from "./intent-look.js"
import { needsTheme } from "./intent-effects.js"
import type { StartRules } from "./start-rules.js"
import { type Area, areaFor, defaultsOf, themeOf } from "./intent-place.js"
import { laneOf, lineEnds, spanOfEnds } from "./intent-line-ends.js"
import { pictureFit } from "./picture-fit.js"
import { needsCard } from "./picture-card.js"
import type { StrokeStyle } from "../model/index.js"
import type { Box } from "../model/index.js"
import type { Geometry } from "../model/index.js"
import { deckProduct, descendantsOf, isLaidOut, propOf, slideOf, zeroBox } from "../model/index.js"
import type { Node } from "../model/index.js"
import type { Text } from "../model/index.js"
import { textHeight } from "../layout/index.js"

type Add = Extract<Intent, { op: "insert"; kind: LayerKind }>

const titleStyles: ReadonlySet<Text["style"]> = new Set(["display", "title"])
function surfaced(draft: Draft, look: IntentLook, now: Now = {}, align: StrokeStyle["align"] = "inside") {
  return surfaceOf(look, defaultsOf(draft), now, align, needsTheme(look) ? themeOf(draft) : undefined)
}

const givenBox = (look: IntentLook, area: Area, h: number = area.h, grows = false): Box => ({
  ...zeroBox,
  ...(look.box === undefined ? { x: area.x, y: area.y, w: area.w, h } : { ...look.box, ...(grows ? { h } : {}) }),
  ...turnOf(look),
})

function emptyPlaceholderOf(
  draft: Draft,
  slide: Node,
  role: "title" | "subtitle",
  starts: StartRules,
): Node | undefined {
  return descendantsOf(draft.doom, slide.id).find((node) => {
    const chars = propOf(node, "text")?.chars
    return propOf(node, "role") === role && (chars === "" || chars === starts[role].chars)
  })
}

function emptyPlaceholderFor(
  draft: Draft,
  slide: Node,
  style: Text["style"],
  boxed: boolean,
  starts: StartRules,
): Node | undefined {
  if (titleStyles.has(style)) return emptyPlaceholderOf(draft, slide, "title", starts)
  return boxed ? undefined : emptyPlaceholderOf(draft, slide, "subtitle", starts)
}

const inkOn = (fill: IntentLook["fill"]) =>
  fill === undefined || (typeof fill === "string" && fill.startsWith("accent")) ? "background" : undefined

function addWords(
  draft: Draft,
  parent: Node,
  slide: Node,
  intent: Add,
  kind: "text" | "shape" | "path",
  starts: StartRules | undefined,
): void {
  if (kind === "text" && intent.text === undefined)
    stop("shape", undefined, "text", "missing", { code: "nonempty-string" })
  const labelled = kind !== "text"
  const geometry =
    kind === "path"
      ? {
          kind: "path" as const,
          d: intent.d ?? stop("shape", undefined, "d", "missing", { code: "path-data" }),
          ...(intent.fillStroke === undefined ? {} : { fillStroke: intent.fillStroke }),
        }
      : (shapeOf(intent, undefined) ?? shapeGeometry("rect"))
  const ink = intent.color ?? inkOn(intent.fill)
  const look: IntentLook =
    labelled && intent.text !== undefined
      ? { ...intent, align: intent.align ?? "center", ...(ink === undefined ? {} : { color: ink }) }
      : intent
  const made = textOfLook(look, undefined, "body", themeOf(draft))
  if (intent.link !== undefined && intent.link !== "none" && made === undefined)
    stop("shape", undefined, "link", "needs", { code: "needs-text" })
  if (intent.resize !== undefined && intent.text === undefined)
    stop("shape", undefined, "resize", "needs", { code: "needs-text" })
  if (kind === "text" && made !== undefined && intent.box === undefined && isLaidOut(parent)) {
    const hugging = { w: intent.resize === "widthAndHeight" ? "hug" : "fill", h: "hug" } as const
    const surface = surfaced(draft, intent, { sizing: hugging })
    create(draft, "shape", parent.id, {
      ...surface,
      geometry: { kind: "rect" },
      sizing: surface.sizing ?? hugging,
      text: made,
    })
    return
  }
  const empty =
    kind === "text" && made !== undefined && starts !== undefined
      ? emptyPlaceholderFor(draft, slide, made.style, intent.box !== undefined, starts)
      : undefined
  const pinned = intent.box !== undefined && intent.sizing?.h === "fixed"
  if (empty !== undefined && intent.box === undefined) {
    const held = propOf(empty, "text") as Text
    const { textStyle: _, ...unstyled } = intent
    const next = textOfLook(unstyled, held, held.style, themeOf(draft)) as Text
    put(draft, empty.id, {
      ...surfaced(draft, intent, {
        fills: propOf(empty, "fills"),
        stroke: propOf(empty, "stroke"),
        box: propOf(empty, "box"),
      }),
      text: {
        ...held,
        chars: next.chars,
        spans: next.spans,
        paras: next.paras,
        alignV: next.alignV,
        ...(intent.resize === undefined ? (pinned ? { resize: "fixed" as const } : {}) : { resize: intent.resize }),
      },
    })
    return
  }
  const titled =
    kind === "text" &&
    made !== undefined &&
    titleStyles.has(made.style) &&
    !descendantsOf(draft.doom, slide.id).some((node) => propOf(node, "role") === "title")
  const area = areaFor(draft, parent, intent.box, titled ? "margins" : "body")
  const hugs = !labelled && made !== undefined
  const wordsHigh = (w: number) => Math.max(1, Math.round(textHeight(made!, themeOf(draft), w)))
  const high = !hugs ? area.h : intent.box === undefined ? Math.min(area.h, wordsHigh(area.w)) : wordsHigh(intent.box.w)
  const alignV = placedText(intent).alignV
  const held = pinned || (intent.box !== undefined && (alignV ?? "top") !== "top" && high <= intent.box.h)
  const grows = hugs && !held
  const filled = labelled && intent.fill === undefined && intent.stroke === undefined
  const values = {
    ...surfaced(draft, intent, {}, kind === "path" ? "center" : "inside"),
    ...(kind === "shape" && intent.radius === undefined ? { radius: defaultsOf(draft).cardRadius } : {}),
    ...(filled ? { fills: [solid("accent1")] } : {}),
    box: givenBox(intent, area, high, grows),
    geometry,
    ...(titled ? { role: "title" as const } : {}),
    ...(made === undefined
      ? {}
      : {
          text: {
            ...made,
            resize: intent.resize ?? (grows ? ("height" as const) : ("fixed" as const)),
            ...(labelled ? { alignV: alignV ?? "center" } : {}),
          },
        }),
  }
  if (empty === undefined) create(draft, "shape", parent.id, values)
  else put(draft, empty.id, values)
}

function lineGeometry(draft: Draft, parent: Node, box: Box, intent: Add): Extract<Geometry, { kind: "line" }> {
  const ends = lineEnds(
    draft,
    { self: null, slide: slideOf(draft.doom, parent.id) },
    {
      kind: "line",
      start: { x: box.x, y: box.y },
      end: { x: box.x + box.w, y: box.y + box.h },
      route: "straight",
      arrows: ["none", "none"],
    },
    intent,
  )
  return {
    kind: "line",
    ...ends,
    route: intent.route ?? "straight",
    arrows: [intent.startArrow ?? "none", askedArrow(intent.arrow, "none")],
    ...(intent.lane === undefined ? {} : { channels: laneOf(ends.start, ends.end, intent.lane) }),
    ...(intent.labelAt === undefined ? {} : { labelAt: intent.labelAt }),
    ...(intent.gap === undefined ? {} : { gap: intent.gap }),
  }
}

function addLine(draft: Draft, parent: Node, intent: Add): void {
  const spanned = intent.box === undefined ? spanOfEnds(draft, parent, intent) : undefined
  const area = spanned ?? areaFor(draft, parent, intent.box)
  const box = givenBox(intent, area, spanned?.h ?? 0)
  const label = labelOfLook(intent, undefined, themeOf(draft))
  create(draft, "shape", parent.id, {
    ...surfaced(
      draft,
      { ...intent, stroke: intent.stroke ?? "text2", strokeWidth: intent.strokeWidth ?? defaultsOf(draft).lineWeight },
      {},
      "center",
    ),
    box,
    geometry: lineGeometry(draft, parent, box, intent),
    ...(label === undefined ? {} : { text: label }),
  })
}

function addFrame(draft: Draft, parent: Node, intent: Add): void {
  if (intent.align === "justify") stop("shape", undefined, "align", "form", { code: "horizontal-align" })
  const area = areaFor(draft, parent, intent.box)
  const layout = layoutOf(intent, undefined, defaultsOf(draft).gap)
  const unlaid = (["columns", "rows", "wrap"] as const).find((field) => intent[field] !== undefined)
  if (layout === undefined && unlaid !== undefined) stop("shape", undefined, unlaid, "needs", { code: "needs-layout" })
  create(draft, "frame", parent.id, {
    ...surfaced(draft, intent),
    box: givenBox(intent, area),
    ...(layout === undefined ? {} : { layout }),
  })
}

const centred = (area: Area, size: { readonly w: number; readonly h: number }) => ({
  x: area.x + Math.round((area.w - size.w) / 2),
  y: area.y + Math.round((area.h - size.h) / 2),
  ...size,
})

function addPicture(draft: Draft, parent: Node, intent: Add): void {
  const image = imageOf(intent.fill) ?? stop("shape", undefined, "fill", "form", { code: "picture-fill" })
  const area = areaFor(draft, parent, intent.box)
  const natural = draft.reading.pictures?.get(image)
  const fitted =
    intent.box !== undefined || natural === undefined ? area : { ...area, ...centred(area, pictureFit(natural, area)) }
  const box = givenBox(intent, fitted)
  const picture = { ...surfaced(draft, intent), geometry: shapeOf(intent, undefined) ?? shapeGeometry("rect") }
  const { cardInset: inset, cardRadius, cardFill } = defaultsOf(draft)
  const filling = picture.fills?.some((paint) => paint.kind === "image" && paint.fit !== "fit") === true
  const bare = filling || deckProduct(draft.doom) === "motion"
  if (bare || !needsCard(draft.doom, parent, natural?.alpha, cardFill)) {
    create(draft, "shape", parent.id, { ...picture, box })
    return
  }
  const { sizing, cell, ...inside } = picture
  const placed = sizing !== undefined || cell !== undefined
  const card = create(draft, "frame", parent.id, {
    ...(sizing === undefined ? {} : { sizing }),
    ...(cell === undefined ? {} : { cell }),
    ...(placed
      ? { layout: { mode: "column" as const, gap: 0, padding: sidesOf(inset), align: "top-left" as const } }
      : {}),
    box: { ...box, x: box.x - inset, y: box.y - inset, w: box.w + 2 * inset, h: box.h + 2 * inset },
    fills: [{ kind: "solid", color: cardFill }],
    radius: cardRadius,
  })
  create(draft, "shape", card, {
    ...inside,
    ...(placed ? { sizing: { w: "fill" as const, h: "fill" as const } } : {}),
    box: { ...zeroBox, x: inset, y: inset, w: box.w, h: box.h },
  })
}

function addTableKind(draft: Draft, parent: Node, intent: Add, kind: TableKind): void {
  const placed = kindRecord(kind).insert({
    look: intent,
    area: () => areaFor(draft, parent, intent.box),
    defaults: () => defaultsOf(draft),
    placement: draft.placement,
    box: (area, h) => givenBox(intent, area, h),
    refuse: (field, fault, expect) => stop("shape", undefined, field, fault, expect),
  })
  fitKind("insert", kind, placed.look)
  const geometry = kindGeometry(kind, placed.geometry)
  if (geometry === undefined) stop("shape", undefined, "kind", "form", { code: "one-of", options: [kind] })
  create(draft, "shape", parent.id, { ...surfaced(draft, placed.look, {}, "center"), box: placed.box, geometry })
}

export function compileInsertLayer(draft: Draft, intent: Add, placeholders: StartRules | undefined): void {
  const parent = living(draft, intent.parent, "parent")
  if (parent.type !== "slide" && parent.type !== "frame")
    stop("shape", parent.id, "parent", "form", { code: "slide-or-frame" })
  const slideId = parent.type === "slide" ? parent.id : slideOf(draft.doom, parent.id)
  const slide = slideId === undefined ? stop("missing", parent.id, "parent") : living(draft, slideId, "parent")
  fitKind("insert", intent.kind, intent)
  compileKind(draft, parent, slide, intent, placeholders)
}

function compileKind(draft: Draft, parent: Node, slide: Node, intent: Add, starts: StartRules | undefined): void {
  switch (intent.kind) {
    case "text":
    case "shape":
    case "path":
      return addWords(draft, parent, slide, intent, intent.kind, starts)
    case "line":
      return addLine(draft, parent, intent)
    case "frame":
      return addFrame(draft, parent, intent)
    case "picture":
      return addPicture(draft, parent, intent)
    default:
      if (inKindTable(intent)) return addTableKind(draft, parent, intent, intent.kind)
  }
}
