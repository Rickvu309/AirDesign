export type ValuesChange = { readonly clears: boolean; readonly values: Readonly<Record<string, number | null>> }

export function valuesChange(choice: number): ValuesChange {
  const which = choice % 4
  if (which === 2) return { clears: true, values: { "radius.card": null } }
  if (which === 3) return { clears: true, values: { "radius.card": null, "gap.group": null } }
  if (which === 0) return { clears: false, values: { "radius.card": [6, 12, 20][Math.floor(choice / 4) % 3]! } }
  return { clears: false, values: { "gap.group": [16, 32][Math.floor(choice / 4) % 2]! } }
}
