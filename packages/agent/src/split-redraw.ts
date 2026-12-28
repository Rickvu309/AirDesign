import type * as doom from "@airdesign/doom"

import { hex } from "./split-layers.js"
import { type Both, fine, isUnsure, type Part, saysOf, type ScreenPart } from "./split-match.js"
import { alike, mergedLooks, mergedText, recoloured } from "./split-merge.js"
import type { Places } from "./split-place.js"
import { misread, sameWords } from "./split-says.js"

export type Values = Record<string, unknown>
type Fit = { readonly scale: number; readonly sharp: boolean; readonly keptOut: boolean }
export type Redrawn = {
  readonly values: Values
  readonly says?: string
  readonly moved?: true
  readonly kept?: true
  readonly unsure?: string
  readonly left?: string
}

const moved = 1.5
export const finest = 0.6

const far = (a: number, b: number, off: number) => Math.abs(a - b) > off

const colourOf = ({ layer }: ScreenPart): doom.Hex | undefined =>
  layer.kind === "picture" && layer.colour !== null ? hex(layer.colour) : undefined

function boxAfter(own: Part, pair: Both, places: Places, scale: number, said: boolean, stays: boolean) {
  const { old, fresh } = pair
  const least = moved * scale
  const inked = !said && own.thing.sort === "words" && old.thing.sort !== fresh.thing.sort
  const [held, first, last] = [own.held.props.box!, old.held.props.box!, fresh.held.props.box!]
  const off = said ? 0.01 : least
  const { box, shifts } = places.placeOf(own, inked)
  const goes = far(box.x, held.x, off) || far(box.y, held.y, off)
  const grows = !inked && !stays && (far(first.w, last.w, off) || far(first.h, last.h, off))
  if (!goes && !grows) return undefined
  const [w, h] = [held.w / first.w, held.h / first.h]
  const sized = grows && alike(w, h, 0.05) ? { w: fine(last.w * w), h: fine(last.h * h) } : {}
  return { box: { ...box, ...sized }, seen: grows || shifts > off }
}

function wordsAfter(own: Part, { old, fresh }: Both, { scale, sharp }: Fit): Redrawn {
  const [mine, then, next] = [own.held.props, old.held.props, fresh.held.props]
  const [reads, says] = [saysOf(old), saysOf(fresh)]
  const written = mine.text
  const off = finest * scale
  if (written === undefined) {
    const values = next.text === undefined ? mergedLooks(mine, then, next, off).props : { text: next.text, fills: null }
    const said = next.text?.chars ?? (reads === says ? undefined : "")
    return {
      values,
      ...(said === undefined ? {} : { says: said }),
      ...(isUnsure(fresh) && reads !== says ? { unsure: says } : {}),
    }
  }
  if (then.text === undefined && reads !== "" && !misread(written.chars, reads)) return { values: {}, kept: true }
  if (next.text !== undefined) {
    const merged = mergedText(written, then.text ?? { ...next.text, chars: written.chars }, next.text, { off, sharp })
    const kept = merged.kept === true ? ({ kept: true } as const) : {}
    if (merged.value === undefined) return { values: {}, ...kept }
    return {
      values: { text: merged.value },
      says: merged.value.chars === written.chars ? "" : merged.value.chars,
      ...kept,
      ...(merged.unlike === true ? { left: says } : {}),
    }
  }
  if (isUnsure(fresh) && sameWords(reads, says)) {
    const color = colourOf(fresh)
    const text = color === undefined ? undefined : recoloured(written, then.text, color)
    const left = then.text !== undefined && sameWords(written.chars, says) ? { left: says } : {}
    return text === undefined ? { values: {}, ...left } : { values: { text }, says: "", ...left }
  }
  if (then.text !== undefined && !sameWords(written.chars, then.text.chars)) return { values: {}, kept: true }
  return { values: { text: null, fills: next.fills }, says: "", ...(isUnsure(fresh) ? { unsure: says } : {}) }
}

export function redrawn(own: Part, pair: Both, places: Places, fit: Fit): Redrawn {
  const { fresh, old } = pair
  const words = own.thing.sort === "words" || fresh.thing.sort === "words"
  const looks = () => {
    const { props, kept } = mergedLooks(own.held.props, old.held.props, fresh.held.props, finest * fit.scale)
    const told = fresh.thing.sort !== "picture" && Object.keys(props).length > 0
    return { values: props, ...(told ? { says: "" } : {}), ...(kept.length > 0 ? { kept: true as const } : {}) }
  }
  const made: Redrawn = fit.keptOut ? { values: {}, left: saysOf(fresh) } : words ? wordsAfter(own, pair, fit) : looks()
  const rewritten =
    words && ("text" in made.values ? textOf(made.values) !== own.held.props.text?.chars : made.says === "")
  const stays = words && !rewritten && saysOf(old) !== saysOf(fresh)
  const place = boxAfter(own, pair, places, fit.scale, rewritten, stays)
  if (place === undefined) return made
  const told = made.says === undefined && place.seen
  return { ...made, values: { ...made.values, box: place.box }, ...(told ? { moved: true } : {}) }
}

const textOf = ({ text }: Values) => (text as doom.Props["text"] | null)?.chars
