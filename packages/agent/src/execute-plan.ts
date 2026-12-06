import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"

import type { ComposeMemory } from "./compose-op.js"
import type { DeckHost, Opened } from "./deck-host.js"
import type { NamedImage } from "./named-image.js"
import { onceIds } from "./once-ids.js"
import { unknownNote, type Verb } from "./verb-fields.js"

export type Plan = {
  readonly opened: Opened
  readonly host: DeckHost
  readonly pendingFonts: ReadonlySet<string>
  readonly run: string
  readonly session: doom.IntentSession
  readonly pictures: Map<string, doom.Natural>
  readonly found: Map<string, NamedImage>
  images: number
  view: doom.Doom
  ops: number
  read: boolean
  shared?: boolean
  readonly intents: doom.Intent[]
  readonly intentOps: { readonly op: number; readonly verb: Verb }[]
  readonly changedWrites: Set<doom.Write>
  readonly names: Map<string, string>
  readonly shots: doom.NodeId[]
  readonly composed: ComposeMemory
  readonly composeRefusals: {
    readonly op: number
    readonly title: unknown
    readonly after: string | null
    readonly note: string
  }[]
  lastComposed?: string
  stopAfter?: boolean
  readonly composeSparse: { readonly slide: string; readonly title: string; readonly note: string }[]
  refused?: { readonly op: number; readonly said: string; readonly answer: Readonly<Record<string, unknown>> }
}

export type OpAnswer = { readonly said: string; readonly fields: Readonly<Record<string, unknown>> }

export class OpRefused extends Error {
  readonly said: string
  readonly answer: Readonly<Record<string, unknown>>
  constructor({ said, fields }: OpAnswer) {
    super(String(fields.note))
    this.said = said
    this.answer = fields
  }
}

export function newPlan(
  opened: Opened,
  host: DeckHost,
  once: string,
  agent: { readonly id: string; readonly name?: string | undefined },
  runId: string | undefined,
  pendingFonts: ReadonlySet<string>,
): Plan {
  const ids = onceIds(once)
  const run = runId ?? ids.run
  const pictures = new Map<string, doom.Natural>()
  const session = doom.intentSession(opened.fold, {
    author: {
      kind: "agent",
      id: agent.id,
      run,
      ...(runId === undefined && agent.name !== undefined ? { name: agent.name } : {}),
    },
    once,
    mint: ids.mint,
    placement: placementRules,
    starts: startRules,
    pictures,
    ...(runId === undefined ? { phase: "start" as const } : {}),
  })
  return {
    opened,
    host,
    pendingFonts,
    run,
    session,
    pictures,
    found: new Map(),
    images: 0,
    view: opened.fold,
    ops: 0,
    read: false,
    intents: [],
    intentOps: [],
    changedWrites: new Set(),
    names: new Map(),
    shots: [],
    composed: { layouts: [], sections: 0 },
    composeRefusals: [],
    composeSparse: [],
  }
}

export function opRefusal(
  plan: Plan,
  op: number,
  verb: Verb,
  answer: Readonly<Record<string, unknown>>,
  asked?: unknown,
): OpAnswer {
  const { note, form, ...rest } = answer
  const listed = unknownNote(plan.view.nodes, verb, answer, asked)
  const said = listed ?? String(note)
  return {
    said,
    fields: {
      ...rest,
      ...(listed !== undefined || form === undefined ? {} : { form }),
      op,
      verb,
      note: `Operation ${String(op)} (${verb}): ${said}`,
    },
  }
}
