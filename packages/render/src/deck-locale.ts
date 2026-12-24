import * as doom from "@airdesign/doom"
import { hanLanguage } from "@airdesign/fonts"

const locales = new WeakMap<doom.Doom, string>()
let latest: { readonly value: doom.Doom; readonly locale: string } | undefined

function sameTexts(before: doom.Doom, after: doom.Doom): boolean {
  if (doom.deckOf(before).language !== doom.deckOf(after).language) return false
  if (before.nodes.size !== after.nodes.size) return false
  for (const [id, node] of after.nodes) {
    const was = before.nodes.get(id)
    if (was === node) continue
    if (was === undefined || doom.propOf(was, "text") !== doom.propOf(node, "text")) return false
    if (doom.parentOf(was) !== doom.parentOf(node)) return false
  }
  return true
}

type LocaleSource = { readonly before: doom.Doom; readonly writes: readonly doom.Write[] }

function keepsLocale(value: doom.Doom, { before, writes }: LocaleSource): boolean {
  if (doom.deckNode(before) !== doom.deckNode(value)) return false
  return writes.every(
    ({ node, prop }) =>
      (prop !== "text" && prop !== "parent") ||
      (prop === "text" && layerLanguage(before, node) === layerLanguage(value, node)),
  )
}

export function deckLocale(value: doom.Doom, from?: LocaleSource): string {
  const known = locales.get(value)
  if (known !== undefined) return known
  let locale: string
  if (from !== undefined && keepsLocale(value, from)) {
    locale = deckLocale(from.before)
  } else if (latest !== undefined && sameTexts(latest.value, value)) {
    locale = latest.locale
  } else {
    const language = doom.deckOf(value).language
    locale = language === undefined || language === "und" ? hanLanguage(doom.deckTexts(value)) : language
  }
  locales.set(value, locale)
  latest = { value, locale }
  return locale
}

function layerLanguage(value: doom.Doom, layer: doom.NodeId): string {
  return hanLanguage([doom.propOf(value.nodes.get(layer), "text")?.chars ?? ""])
}
