import type { IntentBox, IntentFill, IntentGradient, IntentLook, IntentPaint, IntentTracks } from "../model/index.js"
import { type Align9, type Track, readAlign, readTrack, sizeMode } from "../model/index.js"
import { languageField } from "../model/index.js"
import { readAngle, readRotation } from "../model/index.js"
import { arrowField, startArrowField } from "../model/index.js"
import { endSchema, readEnd } from "../model/index.js"
import { insertField } from "../model/index.js"
import { linkField } from "../model/index.js"
import { limits } from "../model/index.js"
import { adjustMost, adjustReach } from "../model/index.js"
import { type Field, choice, field, flag, number, string } from "../model/index.js"
import { shadowFields } from "../model/index.js"
import { slideLookFields } from "../model/index.js"
import { idSchema, readAfter, readGroup, readId } from "../model/index.js"
import { type LayerKind, type LookField, type NodeKind, layerKinds, nodeKinds } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import type { TreeNode } from "../history/index.js"
import {
  type ColorVar,
  type EffectStyleName,
  type Hex,
  type IntentColor,
  type Px,
  type Sides,
  colorVars,
  effectStyleNames,
  px,
  readHex,
  size,
} from "../model/index.js"
import {
  type Reader,
  colorMatching,
  boolean,
  detailOf,
  finite,
  integer,
  list,
  literal,
  matching,
  object,
  quad,
  record,
  refined,
  union,
  variant,
  words,
  wrongForm,
} from "../model/index.js"
import { embeddedPngLimits } from "../model/index.js"
import type { DeckDefinitions, Refusal } from "../model/index.js"
import { textStyleNames } from "../model/index.js"
import { type Theme, readTheme } from "../model/index.js"
import { pathLimit, readPathData } from "../model/index.js"
import { shapeNames } from "../layout/index.js"
import { cropField, paragraphAligns, pickFrom } from "../model/index.js"
import { rangesOf, wordLooksOf } from "./word-looks.js"
import { type NamedLook, namedValues } from "./intent-named.js"
import { readDeckSize, type Props } from "../model/index.js"
import { type ValueChanges, readValueChanges } from "../model/index.js"
import type { Motion, Shot, Timing, Variables } from "../model/index.js"

export type { IntentBox, IntentFill, IntentGradient, IntentLook } from "../model/index.js"
export type { IntentColor } from "../model/index.js"

export type DeckLook = {
  readonly name?: string
  readonly nameFollows?: boolean
  readonly language?: string
  readonly theme?: Theme
  readonly colors?: { readonly [K in ColorVar]?: Hex }
  readonly fonts?: { readonly heading?: string; readonly body?: string }
  readonly values?: ValueChanges
}
export type SlideGroup = NodeId | "new"
export type Direction = (typeof directions)[number]
type Targets = { readonly targets: readonly NodeId[] }

type Named = { readonly named?: NamedLook }

export type Intent =
  | ({ readonly op: "insert"; readonly kind: LayerKind; readonly parent: NodeId } & Omit<IntentLook, "box"> & {
        readonly box?: IntentBox
      } & Named)
  | ({
      readonly op: "insert"
      readonly kind: "slide"
      readonly after?: NodeId | null
      readonly group?: SlideGroup
    } & IntentLook)
  | ({ readonly op: "update"; readonly target: string; readonly detach?: boolean } & IntentLook & Named)
  | ({ readonly op: "replace"; readonly target: NodeId; readonly kind: LayerKind } & IntentLook & Named)
  | ({ readonly op: "copy" } & Targets)
  | {
      readonly op: "paste"
      readonly piece: TreeNode
      readonly parent: NodeId
      readonly box?: { readonly x: Px; readonly y: Px; readonly w?: Px; readonly h?: Px }
    }
  | {
      readonly op: "rebuild"
      readonly target: NodeId
      readonly base: TreeNode
      readonly next: TreeNode
      readonly release?: { readonly node: NodeId; readonly fields: readonly string[] }
    }
  | {
      readonly op: "define"
      readonly entries: Readonly<Record<string, DeckDefinitions[string] | null>>
      readonly follow?: readonly { readonly target: NodeId; readonly base: TreeNode; readonly next: TreeNode }[]
    }
  | {
      readonly op: "film"
      readonly entries?: Readonly<Record<string, unknown>>
      readonly shot?: {
        readonly target?: NodeId
        readonly after?: NodeId | null
        readonly name?: string
        readonly notes?: string
        readonly props?: Shot
        readonly timing?: Timing
      }
      readonly motion?: ReadonlyMap<NodeId, Motion | null>
    }
  | {
      readonly op: "repaint"
      readonly target: NodeId
      readonly from: string
      readonly to: string
      readonly card?: boolean
    }
  | ({
      readonly op: "move"
      readonly parent?: NodeId
      readonly after?: NodeId | null
      readonly before?: NodeId
      readonly group?: SlideGroup
      readonly box?: NonNullable<IntentLook["box"]>
    } & Targets)
  | ({ readonly op: "reorder"; readonly direction: Direction } & Targets)
  | ({ readonly op: "remove" } & Targets)
  | ({ readonly op: "group" } & Targets & IntentLook & Named)
  | { readonly op: "ungroup"; readonly target: NodeId }
  | ({ readonly op: "variables"; readonly size?: Props["size"] } & DeckLook)

export type IntentRefusal = Refusal & {
  readonly change: string
  readonly at?: number
  readonly field?: string
  readonly kind?: NodeKind
}

const colorSchema = { $ref: "#/$defs/color" }
const tintedName = new RegExp(`^(${colorVars.join("|")})([+-](100|[1-9][0-9]?))?$`)
export const readColor = colorMatching(tintedName, 16, { code: "theme-color" }) as Reader<IntentColor>

const id = () => field<NodeId>(idSchema, readId)

const readNone = literal(["none"] as const)

const readFontName = matching(/^[A-Za-z0-9][A-Za-z0-9 ]{0,99}$/, 100, { code: "font-name" })
const readIconName = matching(/^([a-z0-9-]+\/)?[a-z0-9-]+$/, 80, { code: "icon-name" })

const boxSides = { x: px(), y: px(), w: size, h: size }

const imageFits = ["fill", "fit", "tile"] as const
const fraction = { type: "number", minimum: 0, maximum: 1 } as const
const gradientMost = 16
const paintSchemas = [
  colorSchema,
  {
    type: "object",
    additionalProperties: false,
    required: ["color"],
    properties: { color: colorSchema, opacity: fraction },
  },
  {
    type: "object",
    additionalProperties: false,
    required: ["image"],
    properties: { image: { type: "string" }, fit: { enum: imageFits }, opacity: fraction },
  },
  {
    type: "object",
    additionalProperties: false,
    required: ["gradient"],
    properties: {
      gradient: { type: "array", items: colorSchema, minItems: 2, maxItems: gradientMost },
      stops: { type: "array", items: fraction, minItems: 2, maxItems: gradientMost },
      angle: { type: "number" },
      radial: { type: "boolean" },
      opacity: fraction,
    },
  },
]
const readOpacity = { opacity: finite(0, 1) }
const readGradient: Reader<IntentGradient> = refined(
  object(
    { gradient: list(readColor, gradientMost, 2) },
    { stops: list(finite(0, 1), gradientMost, 2), angle: readAngle, radial: boolean, ...readOpacity },
  ),
  ({ gradient, stops }) =>
    stops === undefined ||
    (stops.length === gradient.length && stops.every((at, index) => index === 0 || at >= stops[index - 1]!)),
  "stops",
  { code: "gradient-stops" },
)
const imageAddress = words(limits.address, 1)
const dataImage = words(embeddedPngLimits.chars, 1)
const readImage: Reader<string> = (raw) =>
  typeof raw === "string" && raw.startsWith("data:") ? dataImage(raw) : imageAddress(raw)
const paintReaders: readonly Reader<IntentPaint>[] = [
  readColor,
  object({ color: readColor }, readOpacity),
  object({ image: readImage }, { fit: literal(imageFits), ...readOpacity }),
  readGradient,
]
const readIntentPaint = union<IntentPaint>({ code: "fill" }, paintReaders)

const readGridCell = object(
  { row: integer(0, 63), col: integer(0, 23) },
  { rowSpan: integer(1, 64), colSpan: integer(1, 24) },
)

const aligns9: readonly Align9[] = (["top", "center", "bottom"] as const).flatMap((v) =>
  (["left", "center", "right"] as const).map((h) => `${v}-${h}` as const),
)
const sizeModes = ["fixed", "hug", "fill"] as const
const extent = finite(0, 100_000)

const tracksField = (most: number) =>
  field<IntentTracks>(
    {
      anyOf: [
        { type: "integer", minimum: 1, maximum: most },
        {
          type: "array",
          minItems: 1,
          maxItems: most,
          items: {
            anyOf: [
              {
                type: "object",
                additionalProperties: false,
                required: ["fr"],
                properties: { fr: { type: "number", minimum: 0.01, maximum: 1_000 } },
              },
              {
                type: "object",
                additionalProperties: false,
                required: ["px"],
                properties: { px: { type: "number", minimum: 0, maximum: 100_000 } },
              },
              { const: "hug" },
            ],
          },
        },
      ],
    },
    union<IntentTracks>({ code: "integer-range", min: 1, max: most }, [
      integer(1, most),
      list<Track>(readTrack, most, 1),
    ]),
  )

type LookFields = { readonly [K in keyof IntentLook]-?: Field<Exclude<IntentLook[K], undefined>> }

const adjustNumber = number(-adjustReach, adjustReach)

const wordLooks = wordLooksOf(field({ ...colorSchema }, readColor), field({ type: "string" }, readFontName))

const lookFields: LookFields & { readonly [K in LookField]: Field<unknown> } = {
  language: languageField,
  d: field(
    {
      type: "string",
      maxLength: pathLimit,
    },
    readPathData,
  ),
  fillStroke: flag(),
  fill: field(
    {
      anyOf: [
        ...paintSchemas,
        { const: "none" },
        { type: "array", items: { anyOf: paintSchemas }, minItems: 1, maxItems: 8 },
      ],
    },
    union<IntentFill>({ code: "fill" }, [readNone, ...paintReaders, list(readIntentPaint, 8, 1)]),
  ),
  stroke: field({ anyOf: [colorSchema, { const: "none" }] }, union({ code: "color-or-none" }, [readColor, readNone])),
  strokeWidth: number(0, 200),
  strokeSides: field<Partial<Sides> | "none">(
    {
      anyOf: [
        { const: "none" },
        {
          type: "object",
          additionalProperties: false,
          properties: Object.fromEntries(
            ["t", "r", "b", "l"].map((side) => [side, { type: "number", minimum: 0, maximum: 200 }]),
          ),
        },
      ],
    },
    union<Partial<Sides> | "none">({ code: "stroke-sides" }, [
      readNone,
      object({}, { t: finite(0, 200), r: finite(0, 200), b: finite(0, 200), l: finite(0, 200) }),
    ]),
  ),
  radius: field<Px | readonly [Px, Px, Px, Px]>(
    {
      anyOf: [
        { type: "number", minimum: 0, maximum: 10_000 },
        { type: "array", items: { type: "number", minimum: 0, maximum: 10_000 }, minItems: 4, maxItems: 4 },
      ],
    },
    union<Px | readonly [Px, Px, Px, Px]>({ code: "number-range", min: 0, max: 10_000 }, [
      finite(0, 10_000),
      quad(finite(0, 10_000)),
    ]),
  ),
  effect: choice<EffectStyleName | "none">([...effectStyleNames, "none"]),
  effectOpacity: number(0, 1),
  link: linkField,
  clip: flag(),
  mask: flag(),
  opacity: number(0, 1),
  text: string(limits.valueBytes),
  insert: insertField,
  textStyle: choice(textStyleNames),
  align: field<NonNullable<IntentLook["align"]>>(
    { enum: [...paragraphAligns, ...aligns9] },
    union<NonNullable<IntentLook["align"]>>({ code: "one-of", options: [...paragraphAligns, ...aligns9] }, [
      literal(paragraphAligns),
      readAlign,
    ]),
  ),
  layout: choice(["row", "column", "grid", "none"]),
  columns: tracksField(24),
  rows: tracksField(64),
  wrap: flag(),
  sizing: field<NonNullable<IntentLook["sizing"]>>(
    {
      type: "object",
      additionalProperties: false,
      properties: {
        w: { enum: [...sizeModes] },
        h: { enum: [...sizeModes] },
        ...Object.fromEntries(
          ["minW", "maxW", "minH", "maxH"].map((limit) => [limit, { type: "number", minimum: 0, maximum: 100_000 }]),
        ),
      },
    },
    object({}, { w: sizeMode, h: sizeMode, minW: extent, maxW: extent, minH: extent, maxH: extent }),
  ),
  cell: field<NonNullable<IntentLook["cell"]>>(
    {
      anyOf: [
        { const: "none" },
        {
          type: "object",
          additionalProperties: false,
          required: ["row", "col"],
          properties: {
            row: { type: "integer", minimum: 0, maximum: 63 },
            col: { type: "integer", minimum: 0, maximum: 23 },
            rowSpan: { type: "integer", minimum: 1, maximum: 64 },
            colSpan: { type: "integer", minimum: 1, maximum: 24 },
          },
        },
      ],
    },
    union<NonNullable<IntentLook["cell"]>>({ code: "one-of", options: ["none", "row", "col"] }, [
      readNone,
      readGridCell,
    ]),
  ),
  gap: number(0, 1_000),
  padding: field<Px | Sides>(
    {
      anyOf: [
        { type: "number", minimum: 0, maximum: 1_000 },
        {
          type: "object",
          required: ["t", "r", "b", "l"],
          additionalProperties: false,
          properties: Object.fromEntries(
            ["t", "r", "b", "l"].map((side) => [side, { type: "number", minimum: 0, maximum: 1_000 }]),
          ),
        },
      ],
    },
    union<Px | Sides>({ code: "padding" }, [
      finite(0, 1_000),
      object({ t: finite(0, 1_000), r: finite(0, 1_000), b: finite(0, 1_000), l: finite(0, 1_000) }),
    ]),
  ),
  icon: field({ type: "string" }, readIconName),
  arrow: arrowField,
  startArrow: startArrowField,
  from: field(endSchema, readEnd),
  to: field(endSchema, readEnd),
  route: choice(["straight", "elbow", "curve"]),
  lane: number(-10_000, 10_000),
  labelAt: number(0, 1),
  box: field(
    {
      type: "object",
      additionalProperties: false,
      properties: { x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" } },
    },
    object({}, boxSides),
  ),
  name: field<string>({ type: "string" }, (raw) => {
    const name = words(limits.name, 1)(raw)
    return name.trim() === "" ? wrongForm({ code: "nonempty-string" }) : name
  }),
  hidden: flag(),
  locked: flag(),
  lineHeight: number(0.5, 5),
  ...wordLooks,
  ranges: rangesOf(wordLooks),
  resize: choice(["widthAndHeight", "height", "fixed"]),
  dash: choice(["solid", "dash", "dot"]),
  fit: choice(["fill", "fit", "crop", "tile"]),
  crop: cropField,
  recolor: field({ anyOf: [colorSchema, { const: "none" }] }, union({ code: "color-or-none" }, [readColor, readNone])),
  shape: choice(shapeNames),
  adjust: field<Readonly<Record<string, number>>>(
    { type: "object", additionalProperties: adjustNumber.schema, maxProperties: adjustMost },
    record(adjustNumber.read, adjustMost),
  ),
  rotation: field<number>({ type: "number" }, readRotation),
  flip: choice(["none", "h", "v", "hv"]),
  notes: field({ type: "string" }, words(limits.valueBytes)),
  ...slideLookFields,
  ...shadowFields(readColor),
}

const readTarget = matching(/^([a-z0-9]{1,16}:[0-9]{1,12}(\.(title|subtitle|body))?|\*\.(title|subtitle|body))$/, 440, {
  code: "target-role",
})

const directions = ["front", "back", "forward", "backward"] as const
const groupSchema = { oneOf: [idSchema, { const: "new" }] }

const placeFields = {
  kind: choice(nodeKinds),
  parent: id(),
  target: field({ type: "string" }, readTarget),
  targets: field(
    { type: "array", items: idSchema, minItems: 1, maxItems: limits.delete },
    list(readId, limits.delete, 1),
  ),
  after: field({ oneOf: [idSchema, { type: "null" }] }, readAfter),
  before: id(),
  group: field(groupSchema, readGroup),
  direction: choice(directions),
  detach: flag(),
  theme: field(
    {
      type: "object",

      required: ["colors", "fonts", "textStyles", "effectStyles"],
      properties: {
        colors: { type: "object" },
        fonts: { type: "object" },
        textStyles: { type: "object" },
        effectStyles: { type: "object" },
      },
      additionalProperties: false,
    },
    readTheme,
  ),
  colors: field(
    {
      type: "object",
      additionalProperties: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
    },
    object({}, Object.fromEntries(colorVars.map((name) => [name, readHex])) as Record<ColorVar, Reader<Hex>>),
  ),
  fonts: field(
    {
      type: "object",
      additionalProperties: false,
      properties: { heading: { type: "string" }, body: { type: "string" } },
    },
    object({}, { heading: readFontName, body: readFontName }),
  ),
  nameFollows: flag(),
} as const

const lookReaders = pickFrom(lookFields, Object.keys(lookFields) as (keyof typeof lookFields)[])
const readLayerKind = literal(layerKinds)
const readInsertLayer = object(
  { parent: readId, kind: literal(nodeKinds) as Reader<LayerKind> },
  { ...lookReaders, box: object(boxSides) },
)
const readInsertSlide = object(
  { kind: literal(["slide"]) },
  { ...pickFrom(placeFields, ["after", "group"]), ...lookReaders },
)
const readInsert = (raw: unknown) =>
  typeof raw === "object" && raw !== null && (raw as { kind?: unknown }).kind === "slide"
    ? readInsertSlide(raw)
    : readInsertLayer(raw)

const read = variant("op", {
  insert: readInsert,
  update: object(pickFrom(placeFields, ["target"]), { ...lookReaders, ...pickFrom(placeFields, ["detach"]) }),
  replace: object({ target: readId, kind: readLayerKind }, lookReaders),
  copy: object(pickFrom(placeFields, ["targets"])),
  move: object(pickFrom(placeFields, ["targets"]), {
    ...pickFrom(placeFields, ["parent", "after", "before", "group"]),
    box: lookFields.box.read,
  }),
  reorder: object(pickFrom(placeFields, ["targets", "direction"])),
  remove: object(pickFrom(placeFields, ["targets"])),
  group: object(pickFrom(placeFields, ["targets"]), lookReaders),
  ungroup: object({ target: readId }),
  variables: object(
    {},
    {
      ...pickFrom(lookFields, ["name", "language"]),
      ...pickFrom(placeFields, ["theme", "colors", "fonts", "nameFollows"]),
      size: readDeckSize,
      values: readValueChanges,
    },
  ),
})

const intentOps = [
  "insert",
  "update",
  "replace",
  "copy",
  "move",
  "reorder",
  "remove",
  "group",
  "ungroup",
  "variables",
] as const

export function readIntent(raw: unknown, variables?: Variables): Intent | (Refusal & { readonly field?: string }) {
  const valued = namedValues(raw, variables)
  if ("refused" in valued) return valued
  try {
    const intent = read(valued.raw) as Intent
    return valued.named === undefined ? intent : ({ ...intent, named: valued.named } as Intent)
  } catch (thrown) {
    return detailOf(thrown)
  }
}

export const lookNames = Object.keys(lookFields) as readonly (keyof IntentLook)[]

const schemasOf = (source: Readonly<Record<string, Field<unknown>>>) =>
  Object.fromEntries(Object.entries(source).map(([key, each]) => [key, each.schema]))

export const intentsSchema = {
  type: "object",
  additionalProperties: false,
  required: ["changes"],
  properties: {
    changes: {
      type: "array",
      minItems: 1,
      maxItems: limits.batch,
      items: { $ref: "#/$defs/change" },
    },
  },
  $defs: {
    id: { type: "string", pattern: "^[a-z0-9]{1,16}:[0-9]{1,12}$" },
    color: {
      type: "string",
      pattern: `^((${colorVars.join("|")})([+-][0-9]{1,3})?|#[0-9a-fA-F]{6})$`,
    },
    change: {
      type: "object",
      additionalProperties: false,
      required: ["op"],
      properties: {
        op: { enum: intentOps },
        ...schemasOf(placeFields),
        kind: { enum: nodeKinds },
        ...schemasOf(lookFields),
      },
    },
  },
} as const
