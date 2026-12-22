import { blockNoteCodes } from "@airdesign/taste"

export const advisoryCodes: ReadonlySet<string> = new Set([
  ...blockNoteCodes,
  "lone-word",
  "icon-off-style",
  "empty-band",
  "font-pair",
  "body-gap",
  "source-moves",
  "title-number",
  "brand-hue",
  "figure-slabs",
  "em-dash",
  "middle-dot",
  "accent-bar",
  "squeezed-chart",
  "drawing-small",
])

const advisory = ({ code }: { readonly code: string }) => advisoryCodes.has(code)

export function parted<T extends { readonly code: string }>(
  found: readonly T[],
): { readonly problems: readonly T[]; readonly advisories: readonly T[] } {
  return { problems: found.filter((each) => !advisory(each)), advisories: found.filter(advisory) }
}
