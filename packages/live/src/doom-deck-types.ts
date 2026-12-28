import type {
  DeckId,
  DoomRunTimes,
  DoomScreenshotsKept,
  DoomRefusal,
  SlideScreenshots,
  TabSelection,
} from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import type { DeckStatus } from "./doom-status.js"
import type { FileStart } from "./doom-remote.js"
import type { Newest } from "./doom-steps.js"
import type { DoomStorage } from "./doom-storage.js"
import type { Slices } from "./turn-replay.js"

export type Notice = {
  readonly once: string
  readonly refused: doom.Refusal["refused"]
  readonly node?: doom.NodeId
  readonly prop?: doom.WriteKey
  readonly field?: string
  readonly because?: string
}

export type Sent = { readonly ok: true; readonly once: string; readonly saved: Promise<void> }
export type Refused = { readonly ok: false; readonly refused: doom.Refusal }

export type Pushed = Sent | { readonly ok: true; readonly unchanged: true } | Refused

export type Turned =
  | Sent
  | { readonly ok: false; readonly reason: "nothing" | "changed" }
  | { readonly ok: false; readonly reason: "refused"; readonly refused: doom.Refusal }

type RunStays = {
  readonly kept: readonly doom.NodeId[]
  readonly later?: readonly doom.NodeId[]
  readonly left: readonly doom.NodeId[]
  readonly waiting: readonly doom.NodeId[]
}

export type TurnedRun =
  | ({ readonly ok: true; readonly once: string; readonly saved: Promise<void> } & RunStays)
  | ({ readonly ok: false; readonly reason: "left" } & RunStays)
  | Exclude<Turned, { readonly ok: true }>
  | { readonly ok: false; readonly reason: "offline" | "size" | "expired" }

export type Redoable =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "changed"; readonly changed: readonly doom.NodeId[] }
  | { readonly ok: false; readonly reason: "nothing" | "offline" | "expired" | "unavailable" }
  | { readonly ok: false; readonly reason: "refused"; readonly refused: doom.Refusal }

export type RedoneRun = Exclude<Redoable, { readonly ok: true }> | Sent

export type Synced =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "offline" | "failing" }
  | { readonly ok: false; readonly reason: "blocked"; readonly refusal: DoomRefusal["refusal"] }

export type DeckRole = "owner" | "can-edit" | "can-view"

export type DoomView = {
  readonly deck: DeckId
  view(): doom.Doom
  server(): doom.Doom
  caught(): doom.Rev
  follow(signal: AbortSignal): Promise<Followed>
  reportScreenshots(rev: number, screenshots: SlideScreenshots): Promise<DoomScreenshotsKept>
  screenshotsWanted(): boolean
  reportSelection(selection: TabSelection | undefined): void
  subscribe(listener: () => void): () => void
}

export type DoomDeck = DoomView & {
  newer(): boolean
  saved(): Promise<boolean>
  role(): DeckRole | undefined
  lost(): number
  pending(): readonly doom.Edit[]
  notices(): readonly Notice[]
  rebuildNotice(): string | null
  clearNotices(): void
  status(): DeckStatus
  mint(): doom.NodeId
  push(
    writes: readonly doom.Write[],
    options?: {
      readonly author?: doom.Author
      readonly step?: string
      readonly read?: doom.Doom
      readonly seen?: doom.Doom
      readonly follows?: string
    },
  ): Pushed
  undo(): Turned
  redo(): Turned
  newest(kind: "undo" | "redo"): Newest | undefined
  undoRun(run: string): Promise<TurnedRun>
  redoRun(run: string): Promise<RedoneRun>
  redoable(run: string): Promise<Redoable>
  runTimes(runs: readonly string[]): Promise<RunTimes | undefined>
  sync(): Promise<Synced>
  catchUp(): Promise<{ readonly ok: boolean }>
}

export type Followed = "stopped" | "gone" | "newer"

export type DoomOptions = {
  readonly source?: "aira"
  readonly start?: FileStart
  readonly once?: () => string
  readonly client?: string
  readonly storage?: DoomStorage
  readonly pause?: (ms: number) => Promise<void>
  readonly measure?: () => doom.Measure | null
  readonly now?: () => number
  readonly slices?: Slices
  readonly refit?: doom.Refit
  readonly redraw?: doom.UndoBy["redraw"]
}

export type Opened = { readonly ok: true; readonly deck: DoomDeck } | Exclude<DoomRefusal, { readonly refusal: "edit" }>

type RunRead = Extract<DoomRunTimes, { readonly ok: true }>["reads"][string]

export type RunTimes = {
  readonly times: ReadonlyMap<string, number>
  readonly reads: ReadonlyMap<string, RunRead>
}
