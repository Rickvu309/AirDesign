import * as z from "zod/v4"

import { advertisedSchema } from "./advertised-schema.js"
import { readFeedbackText } from "./feedback.js"
import { readExecute } from "./execute-wire.js"
import { inputRefusal, readInput } from "./wire.js"
import { readAppState } from "./read-wire.js"
import { sharedSchemas } from "./shared-schema.js"
import { readRun, type WireReader } from "./wire.js"

const readOptionalName = readInput(z.strictObject({ name: z.string().exactOptional() }), inputRefusal)

type OpDetails = {
  readonly kind: "query" | "command"
  readonly destructive?: true
  readonly idempotent?: true
  readonly openWorld?: true
}

export type OpRow = OpDetails & {
  readonly runsOn: "server" | "device"
  readonly title: string
  readonly description: string
  readonly read: WireReader
  readonly view?: true
}

export type AgentOp = keyof typeof catalog & string

export type AgentTool<Op extends string = AgentOp> = {
  readonly name: string
  readonly op: Op
  readonly title: string
  readonly description: string
  readonly runsOn: "server" | "device"
  readonly readOnlyHint: boolean
  readonly destructiveHint: boolean
  readonly idempotentHint: boolean
  readonly openWorldHint: boolean
  readonly view: boolean
}

export const catalog = {
  send_feedback: {
    title: "Send feedback",
    kind: "command",
    runsOn: "server",
    openWorld: true,
    read: readFeedbackText,
    description: "Send only when the person asks or a fault blocks you. Describe the fault without deck content.",
  },
  stop_run: {
    title: "Finish run",
    idempotent: true,
    kind: "command",
    runsOn: "server",
    read: readRun,
    description:
      "Call when your run is finished, with the runId from airdesign_execute, so a person's edits stop closing layers to you.",
  },
  undo_run: {
    title: "Undo run",
    idempotent: true,
    destructive: true,
    kind: "command",
    runsOn: "server",
    read: readRun,
    description:
      "Undo your own run. Send the runId from airdesign_execute. The answer says what came back and what stayed, and why.",
  },
  execute: {
    title: "Edit deck",
    kind: "command",
    runsOn: "server",
    destructive: true,
    openWorld: true,
    view: true,
    read: readExecute,
    description:
      'Create, read or edit a deck with JavaScript. Edits land as one undo step. Read airdesign_read_skill with name "execute" for operations and examples.',
  },
  get_app_state: {
    title: "List decks",
    kind: "query",
    runsOn: "server",
    view: true,
    read: readAppState,
    description: "List your decks and see the deck and selection in an open tab.",
  },
  get_style: {
    title: "Read style",
    kind: "query",
    runsOn: "server",
    read: readOptionalName,
    description: "Read an AirDesign visual style and its parameters. Omit name to list available styles.",
  },
  read_skill: {
    title: "Read guide",
    kind: "query",
    runsOn: "server",
    read: readOptionalName,
    description: "Read an AirDesign guide. Omit name for the index.",
  },
} as const satisfies Readonly<Record<string, OpRow>>

const inputSchemas = new Map<AgentOp, Readonly<Record<string, unknown>>>()

function builtInputSchema(op: AgentOp): Readonly<Record<string, unknown>> {
  return sharedSchemas(advertisedSchema(z.toJSONSchema(catalog[op].read.input, { io: "input" })))
}

export function toolInputSchema(op: AgentOp): Readonly<Record<string, unknown>> {
  const known = inputSchemas.get(op)
  if (known !== undefined) return known
  const built = builtInputSchema(op)
  inputSchemas.set(op, built)
  return built
}

function toolOrder(left: AgentTool<string>, right: AgentTool<string>): number {
  if (left.name < right.name) return -1
  if (left.name > right.name) return 1
  return 0
}

export function projectTools<Ops extends Readonly<Record<string, OpRow>>>(
  ops: Ops,
): readonly AgentTool<keyof Ops & string>[] {
  const tools: AgentTool<keyof Ops & string>[] = []
  for (const [op, row] of Object.entries(ops)) {
    if (row.runsOn !== "server" && row.runsOn !== "device") {
      throw new Error(`agent tool ${op} must say where it runs`)
    }
    tools.push({
      name: `airdesign_${op}`,
      op: op as keyof Ops & string,
      title: row.title,
      description: row.description,
      runsOn: row.runsOn,
      readOnlyHint: row.kind !== "command",
      destructiveHint: row.destructive === true,
      idempotentHint: row.kind !== "command" || row.idempotent === true,
      openWorldHint: row.openWorld === true,
      view: row.view === true,
    })
  }
  tools.sort(toolOrder)
  return tools
}
