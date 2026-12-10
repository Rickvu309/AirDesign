export type ServedRoute = {
  readonly method: string
  readonly path: string
  readonly serve: (visit: never) => Promise<void>
}

export type ProjectedTool = {
  readonly name: string
  readonly op: string
  readonly title: string
  readonly description: string
  readonly readOnlyHint: boolean
  readonly destructiveHint: boolean
  readonly idempotentHint: boolean
  readonly openWorldHint: boolean
}

export type DocsFacts = {
  readonly tools: readonly {
    readonly name: string
    readonly title: string
    readonly description: string
    readonly annotations: {
      readonly readOnlyHint: boolean
      readonly destructiveHint: boolean
      readonly idempotentHint: boolean
      readonly openWorldHint: boolean
    }
    readonly inputSchema: Readonly<Record<string, unknown>>
  }[]
  readonly guides: readonly { readonly name: string; readonly description: string }[]
  readonly routes: readonly { readonly method: string; readonly path: string; readonly session: boolean }[]
  readonly settings: readonly Readonly<Record<string, string>>[]
}

export declare const regenCommand: string

export declare function factsOf<Op extends string>(sources: {
  readonly routes: readonly ServedRoute[]
  readonly tools: readonly (ProjectedTool & { readonly op: Op })[]
  readonly inputSchemaOf: (op: Op) => Readonly<Record<string, unknown>>
  readonly guides: readonly { readonly name: string; readonly description: string; readonly listed: boolean }[]
  readonly settings: readonly object[]
}): Promise<DocsFacts>

export declare function referencePages(facts: DocsFacts): Map<string, string>
