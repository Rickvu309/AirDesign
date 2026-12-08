import type * as doom from "@airdesign/doom"

import type { Answer } from "./answer.js"

export type OperationContext = {
  readonly view: doom.Doom
  readonly node: (id: unknown, field: string) => doom.Node
  readonly edit: (
    intent: Readonly<Record<string, unknown>> & { readonly op: string },
  ) => Promise<readonly doom.NodeId[]>
  readonly refuse: (answer: Answer) => never
  readonly screenshot: (slide: doom.NodeId) => void
}

export type Operation<Name extends string = string> = {
  readonly name: Name
  readonly fields: readonly string[]
  readonly example: string
  readonly run: (at: OperationContext, fields: Readonly<Record<string, unknown>>) => unknown
}

export const defineOperation = <const Name extends string>(operation: Operation<Name>): Operation<Name> => operation

export function targeted(fields: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const { target, targets, ...rest } = fields
  const one = target === undefined ? [] : [target]
  const many = Array.isArray(targets) ? targets : targets === undefined ? [] : [targets]
  return { ...rest, targets: [...one, ...many] }
}
