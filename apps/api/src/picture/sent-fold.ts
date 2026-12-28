import * as doom from "@airdesign/doom"

export type SentFold = {
  readonly stored: unknown
  readonly bands: readonly (readonly [doom.NodeId, NonNullable<ReturnType<NonNullable<doom.Doom["bands"]>["get"]>>])[]
}

export const sentFold = (fold: doom.Doom): SentFold => ({
  stored: doom.foldToJson(fold),
  bands: [...(fold.bands ?? [])],
})

export function foldSent({ stored, bands }: SentFold): doom.Doom | undefined {
  const fold = doom.readFold(stored)
  return fold === undefined || bands.length === 0 ? fold : { ...fold, bands: new Map(bands) }
}
