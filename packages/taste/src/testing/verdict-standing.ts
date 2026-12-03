export function verdictStandingFault({
  failing,
  ceiling,
  provisional,
  final,
}: {
  failing: number
  ceiling: number
  provisional: readonly string[]
  final: boolean
}): string | undefined {
  if (final) {
    if (failing > 0) return `${failing} failing verdict pair${failing === 1 ? "" : "s"}; final mode allows none`
    if (provisional.length > 0)
      return `${provisional.length} provisional verdict pair${provisional.length === 1 ? "" : "s"} only Anthropic models settle; final mode allows none:\n${[...provisional].sort().join("\n")}`
    return undefined
  }
  if (failing > ceiling)
    return `${failing} failing verdict pairs, above the ceiling of ${ceiling} in packages/taste/files/verdict-ceiling.json`
  return undefined
}
