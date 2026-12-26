import { type DeckDefinitions, type DefinitionWriteKey, definitionLimits, readDefinitions } from "./deck-definitions.js"
import { type DeckValues, type ValueWriteKey, readDeckValues } from "./deck-values.js"
import { type Film, type FilmWriteKey, readFilm } from "./film.js"
import { readShot, shotBlock } from "./film-shot.js"
import { type Hand, type HandWriteKey, readHand } from "./hand-marks.js"
import { readLanguage } from "./language.js"
import { type Product, limits, products } from "./limits.js"
import { type OrderKey, readOrderKey } from "./order-key.js"
import { type Geometry, readGeometry } from "./geometry.js"
import { type NodeId, readNodeId } from "./ids.js"
import {
  type Cell,
  type GraphPlace,
  type Layout,
  type PlotPlace,
  type Sizing,
  readCell,
  readGraphPlace,
  readLayout,
  readPlotPlace,
  readSizing,
} from "./layout.js"
import {
  type Effect,
  type EffectStyleName,
  type Paint,
  type Px,
  type StrokeStyle,
  effectStyleNames,
  px,
  readEffectList,
  readPaint,
  readStrokeStyle,
  size,
} from "./paint.js"
import {
  type Reader,
  boolean,
  describe,
  detailOf,
  finite,
  integer,
  type JsonObject,
  jsonObject,
  list,
  literal,
  naming,
  object,
  oneOf,
  quad,
  Reject,
  reject,
  type ReadShape,
  shaped,
  shapeOf,
  words,
} from "./read-kit.js"
import { readLink } from "./link.js"
import { type Motion, readMotion, readTiming, type Timing } from "./motion.js"
import type { Refusal } from "./refusal.js"
import { type Text, readText } from "./text.js"
import { type Theme, type ThemeKey, readTheme } from "./theme.js"
import { bindable } from "./variables.js"

export const nodeTypes = ["deck", "slideRow", "slide", "frame", "shape"] as const
export type NodeType = (typeof nodeTypes)[number]

export type Origin = {
  readonly block: string
  readonly v?: number
  readonly props: JsonObject
  readonly form?: string
}
export type Bound = Readonly<Record<string, string>>

export type Props = {
  readonly type: NodeType
  readonly parent: { readonly id: NodeId; readonly at: OrderKey } | null
  readonly name: string
  readonly hidden: boolean
  readonly locked: boolean
  readonly box: {
    readonly x: Px
    readonly y: Px
    readonly w: Px
    readonly h: Px
    readonly rotation: number
    readonly flipH: boolean
    readonly flipV: boolean
  }
  readonly sizing: Sizing
  readonly cell: Cell
  readonly plot: PlotPlace
  readonly graph: GraphPlace
  readonly absolute: boolean
  readonly opacity: number
  readonly fills: readonly Paint[]
  readonly strokes: readonly Paint[]
  readonly stroke: StrokeStyle
  readonly radius: Px | readonly [Px, Px, Px, Px]
  readonly effects: readonly Effect[] | EffectStyleName
  readonly geometry: Geometry
  readonly text: Text
  readonly layout: Layout
  readonly clip: boolean
  readonly mask: boolean
  readonly link: string | NodeId
  readonly role: "title" | "subtitle" | "body" | "number" | "footer" | "picture"
  readonly notes: Text
  readonly transition: { readonly kind: "none" | "fade" | "push" | "smartMove"; readonly ms: number }
  readonly skipped: boolean
  readonly motion: Motion
  readonly timing: Timing
  readonly theme: Theme
  readonly size: { readonly w: Px; readonly h: Px }
  readonly product: Product
  readonly nameFollows: boolean
  readonly language: string
  readonly origin: Origin
  readonly bound: Bound
  readonly hand: Hand
  readonly definitions: DeckDefinitions
  readonly values: DeckValues
  readonly film: Film
}
export type PropName = keyof Props
export type WriteKey = PropName | ThemeKey | DefinitionWriteKey | ValueWriteKey | FilmWriteKey | HandWriteKey

export type PropSpec<K extends PropName> = {
  readonly read: (raw: unknown) => Props[K] | Refusal
  readonly conflict: "last" | "base"
}

export const accepts = {
  deck: ["type", "name", "theme", "size", "product", "nameFollows", "language", "definitions", "values", "film"],
  slideRow: ["type", "parent", "name", "hidden"],
  slide: ["type", "parent", "name", "hidden", "fills", "layout", "notes", "transition", "skipped", "timing"],
  frame: [
    "type",
    "parent",
    "name",
    "hidden",
    "locked",
    "box",
    "sizing",
    "cell",
    "plot",
    "graph",
    "absolute",
    "opacity",
    "fills",
    "strokes",
    "stroke",
    "radius",
    "effects",
    "layout",
    "clip",
    "mask",
    "link",
    "role",
    "origin",
    "bound",
    "hand",
    "motion",
  ],
  shape: [
    "type",
    "parent",
    "name",
    "hidden",
    "locked",
    "box",
    "sizing",
    "cell",
    "plot",
    "graph",
    "absolute",
    "opacity",
    "fills",
    "strokes",
    "stroke",
    "radius",
    "effects",
    "geometry",
    "text",
    "link",
    "mask",
    "role",
    "bound",
    "hand",
    "motion",
  ],
} as const satisfies Readonly<Record<NodeType, readonly PropName[]>>

export const holds = {
  deck: ["slideRow"],
  slideRow: ["slide"],
  slide: ["frame", "shape"],
  frame: ["frame", "shape"],
  shape: [],
} as const satisfies Readonly<Record<NodeType, readonly NodeType[]>>

const refusing =
  <T>(reader: Reader<T>) =>
  (raw: unknown): T | Refusal => {
    try {
      return reader(raw)
    } catch (thrown) {
      if (!(thrown instanceof Reject)) throw thrown
      return { refused: thrown.kind }
    }
  }

function spec<K extends PropName>(reader: Reader<Props[K]>, conflict: PropSpec<K>["conflict"] = "last"): PropSpec<K> {
  return { read: shaped(refusing(reader), reader), conflict }
}

const refusingWithReason =
  <T>(reader: Reader<T>) =>
  (raw: unknown): T | Refusal => {
    try {
      return reader(raw)
    } catch (thrown) {
      return detailOf(thrown)
    }
  }

const refusingNamed =
  <T>(reader: Reader<T>) =>
  (raw: unknown): T | Refusal => {
    try {
      return reader(raw)
    } catch (thrown) {
      if (!(thrown instanceof Reject)) throw thrown
      return thrown.field === undefined ? { refused: thrown.kind } : { refused: thrown.kind, field: thrown.field }
    }
  }

const readOrder: Reader<OrderKey> = (raw) => readOrderKey(raw) ?? reject()
const readId: Reader<NodeId> = (raw) => readNodeId(raw) ?? reject()
const readParent = object({ id: readId, at: readOrder })
const readOptionalParent: Reader<Props["parent"]> = shaped((raw) => (raw === null ? null : readParent(raw)), readParent)
const corner = px(0, 100_000)
const readBox = object({
  x: px(),
  y: px(),
  w: size,
  h: size,
  rotation: finite(-3600, 3600),
  flipH: boolean,
  flipV: boolean,
})
export const readDeckSize: Reader<Props["size"]> = object({ w: finite(1, 100_000), h: finite(1, 100_000) })
const originShape = object(
  { block: words(limits.name, 1), props: jsonObject },
  { v: integer(1, definitionLimits.v), form: words(limits.name, 1) },
)
const readOrigin: Reader<Origin> = describe(
  (raw) => {
    const origin = originShape(raw)
    return origin.block === shotBlock
      ? { ...origin, props: naming("props", () => readShot(origin.props)) as unknown as JsonObject }
      : origin
  },
  () => ({ origin: shapeOf(originShape), [shotBlock]: shapeOf(readShot) }),
)
const readName = words(limits.name)
const fieldPath = /^[a-z][A-Za-z]*(\.[A-Za-z0-9]+){0,7}$/
const readBound: Reader<Bound> = (raw) => {
  const given = jsonObject(raw)
  const entries = Object.entries(given)
  if (entries.length > limits.bound) return reject("limit")
  for (const [field, name] of entries)
    if (typeof name !== "string" || field.length > limits.name || !fieldPath.test(field) || !bindable(name, field))
      return reject()
  return given as Bound
}

export const props: { readonly [K in PropName]: PropSpec<K> } = {
  type: spec(literal(nodeTypes)),
  parent: spec(readOptionalParent),
  name: spec(
    shaped((raw) => {
      const name = readName(raw)
      return name.trim() === "" ? reject() : name
    }, readName),
  ),
  hidden: spec(boolean),
  locked: spec(boolean),
  box: spec(readBox),
  sizing: spec(readSizing),
  cell: spec(readCell),
  plot: spec(readPlotPlace),
  graph: spec(readGraphPlace),
  absolute: spec(boolean),
  opacity: spec(finite(0, 1)),
  fills: spec(list(readPaint, 32), "base"),
  strokes: spec(list(readPaint, 32), "base"),
  stroke: spec(readStrokeStyle),
  radius: spec(oneOf<Px | readonly [Px, Px, Px, Px]>(corner, quad(corner))),
  effects: spec(oneOf<readonly Effect[] | EffectStyleName>(readEffectList, literal(effectStyleNames)), "base"),
  geometry: spec(readGeometry),
  text: spec(readText, "base"),
  layout: spec(readLayout),
  clip: spec(boolean),
  mask: spec(boolean),
  link: spec(readLink),
  role: spec(literal(["title", "subtitle", "body", "number", "footer", "picture"])),
  notes: spec(readText, "base"),
  transition: spec(object({ kind: literal(["none", "fade", "push", "smartMove"]), ms: integer(0, 60_000) })),
  skipped: spec(boolean),
  motion: { read: shaped(refusingWithReason(readMotion), readMotion), conflict: "last" },
  timing: { read: shaped(refusingWithReason(readTiming), readTiming), conflict: "last" },
  theme: spec(readTheme),
  size: spec(readDeckSize),
  product: spec(literal(products)),
  nameFollows: spec(boolean),
  language: spec(readLanguage),
  origin: { read: shaped(refusingWithReason(readOrigin), readOrigin), conflict: "last" },
  bound: spec(readBound),
  hand: { read: shaped(refusingNamed(readHand), readHand), conflict: "last" },
  definitions: { read: shaped(refusingNamed(readDefinitions), readDefinitions), conflict: "last" },
  values: { read: shaped(refusingNamed(readDeckValues), readDeckValues), conflict: "last" },
  film: { read: shaped(refusingWithReason(readFilm), readFilm), conflict: "last" },
}

export function storedShape(): ReadShape {
  return {
    layers: Object.fromEntries(nodeTypes.map((type) => [type, [...accepts[type]]])),
    holds: Object.fromEntries(nodeTypes.map((type) => [type, [...holds[type]]])),
    props: Object.fromEntries(Object.entries(props).map(([name, each]) => [name, shapeOf(each.read)])),
  }
}
