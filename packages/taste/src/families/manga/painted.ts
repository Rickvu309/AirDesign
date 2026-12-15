import { colourFx, ordered } from "../fx/index.js"
import type { Box, CharacterSpec } from "./character.js"
import { coloured } from "./colour.js"
import { mangaFacts as f } from "./facts.js"
import type { Flat } from "./view.js"
import { type Stroke, mapped, moved } from "./ink.js"
import { type ScriptName, scripts } from "./scripts.js"
import { groundShadow } from "./ground.js"

type Framed = { readonly scale: number; readonly at: Flat }

export function painted(
  strokes: readonly Stroke[],
  spec: CharacterSpec & { readonly script: ScriptName },
  place: Framed,
  line: number,
  box: Box,
): readonly Stroke[] {
  const zoom = Math.max(1, place.scale / line)
  const drawn = strokes.map((stroke) => moved(stroke, { scale: place.scale / zoom, at: [0, 0], line }))
  const tinted = coloured(drawn, spec).map((stroke) => ({
    ...stroke,
    d: mapped(stroke.d, (x, y) => [place.at[0] + x * zoom, place.at[1] + y * zoom]),
  }))
  const ground = groundShadow(tinted, spec.script, spec.light ?? f.rightAngle, box)
  const body = ground === undefined ? tinted : [ground, ...tinted]
  return ordered(colourFx(body, scripts[spec.script], spec.fx ?? [], box), body)
}
