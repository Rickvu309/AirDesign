export const markedField = (prop: string): string | undefined =>
  prop.startsWith("hand.") && prop !== "hand.block" ? prop.slice("hand.".length).split(".")[0] : undefined
