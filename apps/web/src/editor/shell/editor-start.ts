import type * as doom from "@airdesign/doom"
import type { AiraStart } from "@/aira/aira-start"
import type { GeneralAccess } from "@/copy/template-copy"
import type { Saving } from "@/editing/save-shown"
import type { ShownPanel } from "./kept-panel"
import type { ShapesShown } from "./shape-tool"
import type { ExportStart } from "@/export/export-flow"
import type { ShareState } from "@/export/share-state"
import type { GridStart } from "../grid/index"
import type { Tool } from "../canvas-gestures/index"

export type EditorStart = {
  readonly panel?: ShownPanel
  readonly tool?: Tool
  readonly editing?: doom.NodeId
  readonly shapes?: ShapesShown
  readonly aira?: AiraStart
  readonly save?: Saving
  readonly export?: ExportStart
  readonly templateAccess?: GeneralAccess
  readonly canMakeTemplate?: boolean
  readonly postExport?: boolean
  readonly share?: ShareState
  readonly viewOnly?: boolean
  readonly grid?: GridStart
  readonly fromAira?: boolean
  readonly sizes?: boolean
}
