import * as doom from "@airdesign/doom"

import type { Answer } from "./answer.js"
import type { Opened } from "./deck-host.js"
import type { NamedImages } from "./named-image.js"
import type { Laid } from "./problems-answer.js"

export type OperationContext = {
  readonly view: doom.Doom
  readonly opened: Opened
  readonly node: (id: unknown, field: string) => doom.Node
  readonly edit: (
    intent: Readonly<Record<string, unknown>> & { readonly op: string },
  ) => Promise<readonly doom.NodeId[]>
  readonly refuse: (answer: Answer) => never
  readonly screenshot: (slide: doom.NodeId) => void
  readonly laid: (slides: readonly doom.NodeId[]) => Promise<Laid>
  readonly images: (names: readonly string[], field: string) => Promise<NamedImages>
  readonly read: () => void
}

export type Operation<Name extends string = string, Field extends string = string> = {
  readonly name: Name
  readonly fields: readonly Field[]
  readonly writes?: true
  readonly example: string
  readonly run: (at: OperationContext, fields: Readonly<Partial<Record<Field, unknown>>>) => unknown
}

export const defineOperation = <const Name extends string, const Field extends string>(
  operation: Operation<Name, Field>,
): Operation<Name, Field> => operation

export function targeted(fields: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const { target, targets, ...rest } = fields
  const one = target === undefined ? [] : [target]
  const many = Array.isArray(targets) ? targets : targets === undefined ? [] : [targets]
  return { ...rest, targets: [...one, ...many] }
}

export const kindWords = (node: doom.Node) => (node.type === "slide" ? "slide" : doom.layerKind(node))
