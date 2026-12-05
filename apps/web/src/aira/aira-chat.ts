import type { AiraQuestion, Run, ModelMessage, SourceBlock, ToolAnswer } from "@airdesign/catalog"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import type { FontIssue } from "@/aira/aira-answers"
import type { AiraRequest, AiraTarget } from "@/aira/aira-target"
import type { WeekUsage } from "@/aira/aira-wire"

export type ToolState = "working" | "done" | "refused" | "stopped"

type ReviewStep =
  | { readonly kind: "review"; readonly state: "working"; readonly slides: number }
  | { readonly kind: "review"; readonly state: "done"; readonly fixes: number }
  | { readonly kind: "review"; readonly state: "refused" | "stopped" }

export type AiraStep =
  | { readonly kind: "text"; readonly text: string }
  | ({ readonly kind: "added" } & AiraRequest)
  | { readonly kind: "question"; readonly id: string; readonly question: AiraQuestion; readonly answer?: string }
  | {
      readonly kind: "tool"
      readonly id: string
      readonly name: string
      readonly state: ToolState
      readonly summary?: string
      readonly redo?: true
      readonly refusal?: string
      readonly bakedLayouts?: readonly string[] | undefined
      readonly fontIssue?: FontIssue
      readonly named?: readonly string[]
      readonly lone?: readonly string[]
      readonly cleared?: readonly string[]
    }
  | { readonly kind: "retry" }
  | ReviewStep

export type AiraEnd =
  | "working"
  | "done"
  | "stopped"
  | "failed"
  | "overloaded"
  | "connection-lost"
  | "turn-open"
  | "cut-off"
  | "out-of-usage"
  | "signed-out"
  | "country"
  | "off"
  | "malformed"
  | "undone"

export type AiraExchange = {
  readonly asked: string
  readonly target?: AiraTarget | undefined
  readonly pickedUp?: true
  readonly files?: readonly AttachmentDetails[]
  readonly steps: readonly AiraStep[]
  readonly run?: Run
  readonly unplanned?: true
  readonly end: AiraEnd
  readonly pageClosed?: true
  readonly runs: readonly string[]
  readonly undoRefused?: true
  readonly undoFailed?: true | "size" | "expired"
  readonly kept?: readonly string[]
  readonly later?: readonly string[]
  readonly left?: readonly string[]
  readonly waiting?: readonly string[]
}

export type AiraChat = {
  readonly deck: string
  readonly history: readonly ModelMessage[]
  readonly requestAt?: number
  readonly openingSources?: readonly SourceBlock[]
  readonly answers: readonly ToolAnswer[]
  readonly exchanges: readonly AiraExchange[]
  readonly usage: WeekUsage | null
}
