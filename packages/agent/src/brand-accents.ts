import { brandImage } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { readableAccent } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"
import { pictureProblem, type NamedImages } from "./named-image.js"

const brandKeys = new Set<string>(["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "link"])

export function brandEntries(colors: unknown) {
  if (typeof colors !== "object" || colors === null || Array.isArray(colors)) return { plain: colors, brands: [] }
  const entries = Object.entries(colors as Record<string, unknown>)
  const brand = ([, value]: readonly [string, unknown]) => typeof value === "string" && brandImage(value) !== undefined
  return {
    plain: Object.fromEntries(entries.filter((entry) => !brand(entry))),
    brands: entries.filter(brand) as [string, string][],
  }
}

export async function brandAccents(
  brands: readonly (readonly [string, string])[],
  theme: doom.Theme,
  find: (name: string, field: string) => Promise<NamedImages>,
): Promise<
  { readonly ok: true; readonly accents: Record<string, doom.Hex> } | { readonly ok: false; readonly refusal: Answer }
> {
  const accents: Record<string, doom.Hex> = {}
  for (const [key, name] of brands) {
    const field = `colors.${key}`
    const note = (said: string) => ({ ok: false as const, refusal: refused("field", { field, note: said }) })
    if (!brandKeys.has(key)) return note(`A brand colour sets accent1 to accent6 or link, not ${key}.`)
    const found = await find(name, field)
    const problem = pictureProblem(name, field, found)
    if (problem !== undefined) return { ok: false, refusal: problem }
    const image = found.get(name)
    const color = image?.ok === true ? image.brand?.color : undefined
    if (color === undefined)
      return note(`${name} has a black, white or grey logo, so it has no brand colour. Give #rrggbb.`)
    const accent = readableAccent(color, theme)
    if (accent === undefined) return note(`No shade of ${color} reads on this deck's backgrounds. Give #rrggbb.`)
    accents[key] = accent
  }
  return { ok: true, accents }
}
