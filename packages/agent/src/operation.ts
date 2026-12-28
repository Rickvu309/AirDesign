import type { DeckId, ExportFormat, PhotoRecipe, StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { refused, type Answer } from "./answer.js"
import type {
  DeckHost,
  DeckStart,
  LookAt,
  Opened,
  PhotoEdited,
  PhotoPlaced,
  PhotoShade,
  PhotoShadow,
  PhotoSplit,
  PlaceAsk,
  Recorded,
  RecordingAsk,
  SplitAsk,
  TraceCrop,
  SongAsk,
  SongKept,
  TraceResult,
} from "./deck-host.js"
import type { NamedImages } from "./named-image.js"
import type { Holds, Laid } from "./problems-answer.js"

export type OperationContext = {
  readonly account: string
  readonly product: doom.Product
  readonly view: doom.Doom
  readonly began: doom.Doom
  readonly opened: Opened
  readonly node: (id: unknown, field: string) => doom.Node
  readonly edit: (
    intent: Readonly<Record<string, unknown>> & { readonly op: string },
  ) => Promise<readonly doom.NodeId[]>
  readonly step: (intent: Stepped) => Promise<readonly doom.NodeId[]>
  readonly allOrNothing: <T>(work: () => Promise<T>) => Promise<T>
  readonly refuse: (answer: Answer) => never
  readonly detached: (node: doom.NodeId) => string
  readonly guarded: (node: doom.NodeId) => boolean
  readonly madeHere: (node: doom.NodeId, prop: "type" | "timing") => boolean
  readonly screenshot: (slide: doom.NodeId, width: number, limit?: number, view?: LookAt) => void
  readonly exportDeck: (format: ExportFormat, slides: readonly doom.NodeId[] | undefined) => void
  readonly sheet: () => void
  readonly everyFormat: () => void
  readonly entered: () => boolean
  readonly enter: (shape: doom.FilmShape) => string | undefined
  readonly laid: (slides: readonly doom.NodeId[], view?: doom.Doom, holds?: Holds) => Promise<Laid>
  readonly measure: (views: readonly doom.Doom[]) => Promise<doom.Measure | undefined>
  readonly fetches: boolean
  readonly images: (names: readonly string[], field: string) => Promise<NamedImages>
  readonly models?: {
    readonly keep: (bytes: Uint8Array) => Promise<string | undefined>
    readonly read: (sha256s: readonly string[]) => Promise<ReadonlyMap<string, Uint8Array>>
  }
  readonly look: (pictures: readonly StoredPicture[], needed?: boolean) => Promise<"seen" | "unseen" | "many">
  readonly traceImage: (asset: StoredPicture, size: number, crop?: TraceCrop) => Promise<TraceResult | "many">
  readonly photo?: {
    readonly recipes: (assets: readonly string[]) => Promise<ReadonlyMap<string, PhotoRecipe>>
    readonly bake: (asset: StoredPicture, recipe: PhotoRecipe) => Promise<PhotoEdited>
    readonly shadow: (asset: StoredPicture, shade: PhotoShade) => Promise<PhotoShadow>
    readonly place: (asset: StoredPicture, ask: PlaceAsk) => Promise<PhotoPlaced>
    readonly split: (asset: StoredPicture, ask: SplitAsk) => Promise<PhotoSplit>
    readonly recording: (ask: RecordingAsk) => Promise<Recorded>
  }
  readonly songs?: (ask: SongAsk) => Promise<SongKept>
  readonly pictures: (nodes: readonly doom.Node[]) => Promise<ReadonlyMap<string, doom.Natural>>
  readonly named: (name: unknown, ids: readonly string[]) => void
  readonly filmNames: () => Promise<readonly string[]>
  readonly read: () => void
  readonly retired: (note: string) => void
  readonly swapped: (notes: readonly string[]) => void
  readonly noted: (notes: (view: doom.Doom) => readonly string[]) => void
  readonly cut: (drawing: string, notes: readonly string[]) => void
}

export const stepped = ["paste", "rebuild", "define", "repaint", "redraw", "film"] as const
type Stepped = Extract<doom.Intent, { readonly op: (typeof stepped)[number] }>

export type AccountHost = Pick<
  DeckHost,
  "open" | "templates" | "template" | "sharing" | "uploadLink" | "photos" | "admin" | "adminCredits" | "adminFeedback"
>

export type Creation = {
  readonly start: DeckStart
  readonly template?: string
  readonly from?: DeckId
  readonly retired?: string
}

export type AccountContext = {
  readonly host: AccountHost
  readonly deck: DeckId | undefined
  readonly once: string
  readonly refuse: (answer: Answer) => never
  readonly shared: () => void
  readonly show: (image: string) => void
  readonly created: boolean
  readonly create: (creation: Creation) => void
}

export type AccountOperation<Name extends string = string, Field extends string = string> = {
  readonly name: Name
  readonly fields: readonly Field[]
  readonly deck: "optional" | "needed" | "none"
  readonly labels?: false
  readonly needs?: "admin"
  readonly guide?: string
  readonly example: string
  readonly run: (at: AccountContext, fields: unknown) => unknown
}

export const defineAccountOperation = <const Name extends string, const Field extends string>(
  operation: AccountOperation<Name, Field>,
): AccountOperation<Name, Field> => operation

type DecklessContext = Pick<OperationContext, "refuse" | "product">

type OperationBase<Name extends string, Field extends string> = {
  readonly deck?: undefined
  readonly name: Name
  readonly fields: readonly Field[]
  readonly product?: doom.Product
  readonly guide?: string
  readonly example: string
}

type Given<Field extends string> = Readonly<Partial<Record<Field, unknown>>>

export type Operation<Name extends string = string, Field extends string = string> = OperationBase<Name, Field> &
  (
    | {
        readonly readsNoDeck?: undefined
        readonly writes?: true
        readonly open?: Readonly<Record<string, unknown>>
        readonly run: (at: OperationContext, fields: Given<Field>) => unknown
      }
    | {
        readonly readsNoDeck: true
        readonly writes?: undefined
        readonly open?: undefined
        readonly run: (at: DecklessContext, fields: Given<Field>) => unknown
      }
  )

export const defineOperation = <const Name extends string, const Field extends string>(
  operation: Operation<Name, Field>,
): Operation<Name, Field> => operation

export function targeted(fields: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const { target, targets, ...rest } = fields
  const one = target === undefined ? [] : [target]
  const many = Array.isArray(targets) ? targets : targets === undefined ? [] : [targets]
  return { ...rest, targets: [...one, ...many] }
}

export function limitOf(at: Pick<OperationContext, "refuse">, limit: unknown, most?: number): number | undefined {
  if (limit === undefined) return undefined
  if (typeof limit === "number" && Number.isInteger(limit) && limit >= 1 && (most === undefined || limit <= most))
    return limit
  const range = most === undefined ? "of 1 or more" : `from 1 to ${most.toLocaleString("en")}`
  return at.refuse(refused("field", { field: "limit", note: `Give a whole number ${range}, or leave limit out.` }))
}

export const kindWords = (node: doom.Node) => (node.type === "slide" ? "slide" : doom.layerKind(node))

export function roots(at: { readonly view: doom.Doom }, added: readonly doom.NodeId[]): readonly doom.NodeId[] {
  const fresh = new Set<string>(added)
  return added.filter((id) => !fresh.has(doom.parentOf(at.view.nodes.get(id))?.id ?? ""))
}
