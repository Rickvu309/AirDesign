import type {
  AdminAgentAnswer,
  AdminAgentAsk,
  AdminCreditAnswer,
  AdminCreditAsk,
  AdminFeedbackAnswer,
  AdminFeedbackAsk,
  AgentTemplateScope,
  DeckId,
  DoomRefusal,
  DoomUndoneTurn,
  ExportFormat,
  FeedbackResult,
  FileFormat,
  PhotoRecipe,
  person,
  ScreenshotView,
  ShotMoment,
  StoredPicture,
  TabSelection,
  ShareAsk,
  TemplateSummary,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { FilmWatched } from "./film-watched.js"
import type { NamedImages } from "./named-image.js"
import type { Truth } from "./redraw-truth.js"

type DeckSummary = {
  readonly deck: DeckId
  readonly name: string
  readonly product: doom.Product
  readonly rev: number
  readonly copiedFrom?: string
}

export type DeckStart = {
  readonly name?: string | undefined
  readonly theme?: doom.Theme | undefined
  readonly product?: doom.Product | undefined
  readonly format?: FileFormat | undefined
  readonly size?: { readonly w: number; readonly h: number } | undefined
}

export type OpenTab = { readonly deck: DeckId; readonly selection?: TabSelection | undefined }

export type Opened = { readonly ok: true; readonly deck: DeckId; readonly rev: number; readonly fold: doom.Doom }
export type Listed = {
  readonly ok: true
  readonly decks: readonly DeckSummary[]
  readonly next?: string
}
export type Landed = { readonly ok: true; readonly deck: DeckId; readonly rev: number }

export type Unmeasured = "fonts" | "time"
export type Measured = {
  readonly measure: doom.Measure
  readonly missing: doom.MissingGlyphs
  readonly pending?: ReadonlySet<string>
  readonly shared?: (fold: doom.Doom, frame: doom.NodeId) => Promise<doom.Measure | Unmeasured>
}

export type RunLog = {
  readonly ok: true
  readonly edits: readonly unknown[]
  readonly replaced: readonly unknown[]
  readonly undone?: DoomUndoneTurn
}

export type SlideShot =
  | string
  | { readonly failure: "fonts" }
  | { readonly failure: "refused"; readonly note: string; readonly viewOnly?: true }

export type LookAt = ScreenshotView & { readonly beats?: readonly number[] }

export type FilmShown =
  | {
      readonly sheets: readonly { readonly data: string; readonly shots: readonly string[] }[]
      readonly film: FilmWatched
      readonly notes: readonly string[]
    }
  | { readonly failure: "fonts" }
  | { readonly failure: "refused"; readonly note: string }

export type Shot = {
  readonly slide: doom.NodeId
  readonly view?: LookAt & { readonly width: number }
}

type ExportAsk = { readonly format: ExportFormat; readonly slides: readonly doom.NodeId[] }

type Exported =
  | { readonly ok: true; readonly url: string; readonly expires: string; readonly file: string; readonly bytes: number }
  | { readonly ok: false; readonly note: string }

export type SheetTile = { readonly number: number; readonly shot: string | undefined }

export type UndoHost = Pick<DeckHost, "open" | "edit" | "run" | "positionsAt" | "measure"> & {
  readonly undoRevs: (deck: DeckId, agent: string) => Promise<ReadonlySet<doom.Rev>>
}

type TemplatesAsked = {
  readonly query: string | undefined
  readonly scope: AgentTemplateScope
  readonly product: doom.Product | undefined
  readonly limit: number
}
export type TemplateMissing = { readonly ok: false; readonly refusal: "missing" }
export type TemplateImagesGone = { readonly ok: false; readonly refusal: "images" }
export type TemplatesFound = { readonly ok: true; readonly templates: readonly TemplateSummary[] }
export type TemplateFound = { readonly ok: true; readonly template: TemplateSummary }

export type Shared =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>> }
  | {
      readonly ok: false
      readonly refusal:
        | "deck"
        | "owner"
        | "missing"
        | "limit"
        | "field"
        | "allowance"
        | "pictures"
        | "nested"
        | "large"
        | "server"
    }

export type UploadLink =
  | { readonly ok: true; readonly url: string; readonly expires: string }
  | { readonly ok: false; readonly refusal: "owner" | "server" }

export const photoSources = [
  "stock",
  "world",
  "art",
  "drawing",
  "icon",
  "3d",
  "illustration",
  "shape",
  "pattern",
  "texture",
  "space",
] as const
export type PhotoSource = (typeof photoSources)[number]

export const iconStyles = [
  "clay",
  "3d",
  "glass",
  "gradient",
  "pastel",
  "plush",
  "bauhaus",
  "comic",
  "chrome",
  "emoji",
  "duotone",
  "solid",
] as const

export type PhotoAsk = {
  readonly query: string
  readonly from?: PhotoSource | undefined
  readonly page?: string | undefined
  readonly style?: (typeof iconStyles)[number] | undefined
  readonly colors?: readonly string[] | undefined
  readonly orientation: "landscape" | "portrait" | "square" | undefined
  readonly count: number
}

export type Photo = {
  readonly number: number
  readonly image: string
  readonly width: number
  readonly height: number
  readonly alt: string
  readonly credit: string
  readonly licence: string
  readonly page: string
}

export type SitePart = "headline" | "heading" | "text" | "button"

export type SiteLook = {
  readonly name?: string
  readonly about?: string
  readonly words: readonly { readonly part: SitePart; readonly text: string }[]
  readonly fonts: readonly { readonly part: SitePart; readonly family: string; readonly weight: string }[]
  readonly colors: readonly { readonly part: "page" | "theme" | "button words" | SitePart; readonly color: string }[]
  readonly twoLooks: boolean
}

export type PhotosFound =
  | {
      readonly ok: true
      readonly from?: PhotoSource
      readonly photos: readonly Photo[]
      readonly sheet?: string
      readonly site?: SiteLook
    }
  | { readonly ok: false; readonly refusal: "address" | "limit" | "many" | "server" | "setup" }
  | { readonly ok: false; readonly refusal: "ask"; readonly ask: PersonAsk }

export type TraceCrop = Pick<doom.Box, "x" | "y" | "w" | "h">

export type Traced = { readonly rgba: Uint8Array; readonly width: number; readonly height: number }

export type TraceResult = Traced | "busy" | "spent" | undefined

export type PersonAsk = NonNullable<ReturnType<typeof person.ask>>

export type Crossing =
  | { readonly hold: Extract<PersonAsk, { readonly kind: "copy" }> }
  | { readonly mark?: () => Promise<void> }

export type PhotoRefusal = { readonly ok: false; readonly refusal: string; readonly note: string }

export type PhotoEdited =
  | {
      readonly ok: true
      readonly asset: StoredPicture
      readonly recipe: PhotoRecipe
      readonly width: number
      readonly height: number
      readonly alpha: boolean
      readonly same: boolean
    }
  | PhotoRefusal

export type PhotoShade = {
  readonly side: "left" | "right" | "above"
  readonly strength: number
  readonly ground: readonly [number, number, number]
}

export type PhotoShadow = { readonly ok: true; readonly asset: StoredPicture; readonly place: TraceCrop } | PhotoRefusal

export const placeMoves = ["still", "closer", "found", "rise"] as const

export type PlaceAsk = {
  readonly wide: number
  readonly tall: number
  readonly deep: number
  readonly size: "true" | "monument"
  readonly move: (typeof placeMoves)[number]
  readonly ratio: number
  readonly sun?: "soft" | readonly [turn: number, high: number]
}

export type PhotoPlaced =
  | {
      readonly ok: true
      readonly works: true
      readonly props: Readonly<Record<string, string | number>>
      readonly depth: StoredPicture
    }
  | { readonly ok: true; readonly works: false; readonly why: string; readonly instead: PlaceAsk["size"] | null }
  | PhotoRefusal

type SplitSides = readonly [number, number, number, number]
type SplitRgb = readonly [number, number, number]
type SplitBase = {
  readonly id: number
  readonly parent: number
  readonly name: string
  readonly box: TraceCrop
}

export type SplitPart = SplitBase &
  (
    | {
        readonly kind: "shape"
        readonly role: string
        readonly radius: SplitSides
        readonly fill:
          | { readonly kind: "flat"; readonly rgb: SplitRgb }
          | { readonly kind: "slope"; readonly at: SplitRgb; readonly across: SplitRgb; readonly down: SplitRgb }
        readonly edge: { readonly rgb: SplitRgb; readonly thick: number; readonly dashed: boolean } | null
        readonly shade: {
          readonly rgb: SplitRgb
          readonly strength: number
          readonly blur: number
          readonly down: number
        } | null
      }
    | {
        readonly kind: "words"
        readonly text: string
        readonly family: string
        readonly weight: number
        readonly size: number
        readonly tracking: number
        readonly pitch: number
        readonly baseline: number
        readonly ascent: number
        readonly descent: number
        readonly color: SplitRgb
        readonly near?: boolean
      }
    | {
        readonly kind: "picture"
        readonly role: string
        readonly colour: SplitRgb | null
        readonly text?: string
        readonly unsure?: boolean
        readonly sheet: StoredPicture
        readonly crop: TraceCrop
      }
  )

export type SplitAsk = { readonly crop?: TraceCrop; readonly words: readonly string[] }
export type PhotoSplit =
  | {
      readonly ok: true
      readonly width: number
      readonly height: number
      readonly clear: boolean
      readonly trouble?: "angled" | "photo" | "small"
      readonly layers: readonly SplitPart[]
    }
  | PhotoRefusal

export type RecordingAsk = {
  readonly sha256: StoredPicture
  readonly bytes: number
  readonly at?: readonly number[]
}
export type RecordedBox = TraceCrop
export type RecordedWords = { readonly box: RecordedBox; readonly text: string; readonly sure: boolean }
export type RecordedScreen = {
  readonly from: number
  readonly to: number
  readonly like: number | null
  readonly pointer: RecordedBox | null
  readonly picture: StoredPicture | null
  readonly words: readonly RecordedWords[] | null
}
export type RecordedEvent = {
  readonly from: number
  readonly to: number
  readonly did: "typed" | "scrolled" | "changed"
  readonly box: RecordedBox
  readonly by: number
  readonly pointer: { readonly x: number; readonly y: number } | null
  readonly pressed: RecordedBox | null
  readonly lit: RecordedBox | null
  readonly waited: RecordedBox | null
}
export type Recorded =
  | {
      readonly ok: true
      readonly send: { readonly url: string; readonly headers: Readonly<Record<string, string>> }
    }
  | { readonly ok: true; readonly seconds: number; readonly pictures: readonly StoredPicture[] }
  | {
      readonly ok: true
      readonly seconds: number
      readonly width: number
      readonly height: number
      readonly screens: readonly RecordedScreen[]
      readonly events: readonly RecordedEvent[]
      readonly touches: readonly { readonly at: number; readonly box: RecordedBox }[]
      readonly pointed: boolean
    }
  | PhotoRefusal

export type SongAsk = Pick<RecordingAsk, "sha256" | "bytes">
export type SongKept =
  | Extract<Recorded, { readonly send: unknown }>
  | { readonly ok: true; readonly seconds: number }
  | { readonly ok: false; readonly refusal: string; readonly note: string }

export type PhotoEditor = {
  readonly recipes: (deck: DeckId, assets: readonly string[]) => Promise<ReadonlyMap<string, PhotoRecipe>>
  readonly bake: (deck: DeckId, asset: StoredPicture, recipe: PhotoRecipe) => Promise<PhotoEdited>
  readonly shadow: (deck: DeckId, asset: StoredPicture, shade: PhotoShade) => Promise<PhotoShadow>
  readonly place: (deck: DeckId, asset: StoredPicture, ask: PlaceAsk) => Promise<PhotoPlaced>
  readonly split: (deck: DeckId, asset: StoredPicture, ask: SplitAsk) => Promise<PhotoSplit>
  readonly recording: (deck: DeckId, ask: RecordingAsk) => Promise<Recorded>
}

export type Models = {
  readonly keep: (deck: DeckId, bytes: Uint8Array) => Promise<string | undefined>
  readonly read: (deck: DeckId, sha256s: readonly string[]) => Promise<ReadonlyMap<string, Uint8Array>>
}

export type Admitted = { readonly ok: true } | { readonly ok: false; readonly text: string }

type Writer = Pick<doom.Author, "kind" | "run">

export type DeckHost = {
  readonly account: string
  readonly sendFeedback: (text: string, once: string) => Promise<FeedbackResult>
  readonly admit: (kind: "tool" | "deck") => Promise<Admitted>
  readonly landedAt: (deck: DeckId, once: string) => Promise<doom.Rev | undefined>
  readonly agentReads: {
    readonly last: (deck: DeckId, agent: string) => Promise<doom.Rev | undefined>
    readonly remember: (deck: DeckId, agent: string, rev: doom.Rev) => Promise<void>
    readonly writers: (deck: DeckId, revs: readonly doom.Rev[]) => Promise<ReadonlyMap<doom.Rev, Writer>>
  }
  readonly withUndo: <T>(deck: DeckId, undo: (host: UndoHost) => Promise<T>) => Promise<T | DoomRefusal>
  readonly list: (cursor: string | undefined, limit: number) => Promise<Listed | DoomRefusal>
  readonly openTab?: () => OpenTab | undefined
  readonly create: (start: DeckStart, once: string) => Promise<Opened | DoomRefusal>
  readonly templates: (asked: TemplatesAsked) => Promise<TemplatesFound | DoomRefusal>
  readonly template: (id: string) => Promise<TemplateFound | TemplateMissing | DoomRefusal>
  readonly createFromTemplate: (
    template: string,
    name: string | undefined,
    once: string,
  ) => Promise<Opened | TemplateMissing | TemplateImagesGone | DoomRefusal>
  readonly createFromDeck: (
    from: DeckId,
    name: string | undefined,
    once: string,
  ) => Promise<Opened | TemplateMissing | TemplateImagesGone | DoomRefusal>
  readonly sharing?: (ask: ShareAsk) => Promise<Shared>
  readonly admin?: (ask: AdminAgentAsk) => Promise<AdminAgentAnswer | "not-found">
  readonly adminCredits?: (ask: AdminCreditAsk) => Promise<AdminCreditAnswer | "not-found">
  readonly adminFeedback?: (ask: AdminFeedbackAsk) => Promise<AdminFeedbackAnswer>
  readonly crossing?: (deck: DeckId, edit: doom.Edit) => Promise<Crossing>
  readonly noteRead?: (decks: readonly DeckId[], whole: boolean) => Promise<void>
  readonly open: (deck: DeckId) => Promise<Opened | DoomRefusal>
  readonly edit: (deck: DeckId, edit: doom.Edit) => Promise<Landed | DoomRefusal>
  readonly run: (deck: DeckId, run: string) => Promise<RunLog | DoomRefusal>
  readonly positionsAt?: (
    deck: DeckId,
    rev: number,
    nodes: readonly doom.NodeId[],
  ) => Promise<doom.LayerPositions | doom.Doom | undefined>
  readonly images?: (deck: DeckId, names: readonly string[]) => Promise<NamedImages>
  readonly models?: Models
  readonly releaseImages?: (deck: DeckId) => Promise<void>
  readonly uploadLink?: (deck: DeckId) => Promise<UploadLink>
  readonly photos?: (ask: PhotoAsk) => Promise<PhotosFound>
  readonly photo?: PhotoEditor
  readonly songs?: (deck: DeckId, ask: SongAsk) => Promise<SongKept>
  readonly look?: (deck: DeckId, pictures: readonly StoredPicture[]) => Promise<string | undefined>
  readonly traceImage?: (deck: DeckId, asset: StoredPicture, size: number, crop?: TraceCrop) => Promise<TraceResult>
  readonly measure?: (
    folds: readonly doom.Doom[],
    layers?: readonly doom.NodeId[],
    extraTexts?: readonly string[],
    scope?: readonly doom.NodeId[],
  ) => Promise<Measured | Unmeasured>
  readonly screenshots?: (
    deck: DeckId,
    fold: doom.Doom,
    slides: readonly doom.NodeId[],
    width?: number,
    view?: ScreenshotView,
  ) => Promise<ReadonlyMap<doom.NodeId, SlideShot> | "no painter">
  readonly filmed?: (
    deck: DeckId,
    fold: doom.Doom,
    shots: readonly doom.NodeId[],
    beats?: readonly number[],
  ) => Promise<FilmShown>
  readonly moments?: (deck: DeckId, fold: doom.Doom, slide: doom.NodeId) => readonly ShotMoment[]
  readonly exportDeck?: (deck: DeckId, fold: doom.Doom, ask: ExportAsk) => Promise<Exported>
  readonly sheet?: (
    size: { readonly w: number; readonly h: number },
    tiles: readonly SheetTile[],
  ) => Promise<string | undefined>
  readonly truth?: Truth
}
