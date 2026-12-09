import type * as doom from "@airdesign/doom"

export const cellsOf = (node: doom.Node | undefined): Record<string, unknown> => {
  const { values, ...rest } = (node ?? {}) as Record<string, unknown>
  return {
    ...rest,
    ...Object.fromEntries(Object.entries(values ?? {}).map(([name, value]) => [`values.${name}`, value])),
  }
}
