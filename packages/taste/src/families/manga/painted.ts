import { counts } from "../../tree/index.js"
import { colourFx, ordered } from "../fx/index.js"
import type { Box, CharacterSpec } from "./character.js"
import { coloured } from "./colour.js"
import type { Flat } from "./view.js"
import { type Stroke, mapped, moved } from "./ink.js"
import { type ScriptName, scripts } from "./scripts.js"
import { wash } from "./wash.js"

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
  const tinted = coloured(drawn, spec)
  const light = spec.light ?? counts({ rest: 45 }).rest
  const ground = wash(drawn, spec.script, light).find((stroke) => stroke.name === "Ground shadow")
  const body = (ground === undefined ? tinted : [ground, ...tinted]).map((stroke) => ({
    ...stroke,
    d: mapped(stroke.d, (x, y) => [place.at[0] + x * zoom, place.at[1] + y * zoom]),
  }))
  return ordered(colourFx(body, scripts[spec.script], spec.fx ?? [], box), body)
}
