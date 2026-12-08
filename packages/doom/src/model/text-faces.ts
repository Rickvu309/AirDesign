import { deckOf } from "./deck-of.js"
import type { NodeId } from "./ids.js"
import type { Doom } from "./doom.js"
import { familyOf, paintedFace } from "./painted-face.js"

export type Face = { readonly font: string; readonly bold: boolean; readonly italic: boolean }
export type FaceNeeds = { readonly faces: readonly Face[]; readonly texts: readonly string[] }

const alphabet = Array.from({ length: 95 }, (_, at) => String.fromCharCode(32 + at)).join("") + "•–—…’‘“”°%€£¥×÷·"

export function doomFaces(doom: Doom, layers?: readonly NodeId[]): FaceNeeds {
  const { theme } = deckOf(doom)
  const styles = Object.values(theme.textStyles)
  const weighted = (font: string) => styles.map((style) => paintedFace(font, style.weight, undefined).font)
  const fonts = new Set([
    theme.fonts.heading,
    theme.fonts.body,
    ...styles.map((style) => paintedFace(theme.fonts[style.font], style.weight, undefined).font),
  ])
  const texts = new Set([alphabet])
  let italic = false
  const nodes = layers === undefined ? doom.nodes.values() : layers.map((id) => doom.nodes.get(id))
  for (const node of nodes) {
    if (node === undefined) continue
    const text = node.type === "shape" ? node.text : undefined
    if (text !== undefined) {
      texts.add(text.chars)
      for (const span of text.spans) {
        if (span.font !== undefined) for (const font of [span.font, ...weighted(span.font)]) fonts.add(font)
        if (span.italic === true) italic = true
      }
    }
  }
  for (const font of fonts) {
    const family = familyOf(font)
    if (family !== font) fonts.add(family)
  }
  const faces = [...fonts].flatMap((font) => [
    { font, bold: false, italic: false },
    { font, bold: true, italic: false },
    ...(italic
      ? [
          { font, bold: false, italic: true },
          { font, bold: true, italic: true },
        ]
      : []),
  ])
  return { faces, texts: [...texts] }
}
