import type { Emit } from "./mesh-math.js"
import { refuse } from "./mesh-math.js"
import { arrow, arrowFields } from "./mesh-arrow.js"
import { bladeFields, blades } from "./mesh-blades.js"
import { chain, chainFields } from "./mesh-chain.js"
import { fastener } from "./mesh-fastener.js"
import { gearFields, gears } from "./mesh-gear-forms.js"
import type { Shape } from "./mesh-machine-kit.js"
import { terrain, terrainFields } from "./mesh-terrain.js"
import { thread } from "./mesh-thread.js"

const machines: Readonly<
  Record<string, readonly [readonly string[], (shape: Shape, emit: Emit, phase: number) => void]>
> = {
  gear: [gearFields, gears],
  thread: [["size", "diameter", "pitch", "length", "internal", "outside", "hand", "segments"], thread],
  fastener: [["form", "size", "length", "thread", "segments"], fastener],
  blades: [bladeFields, blades],
  arrow: [arrowFields, arrow],
  terrain: [terrainFields, terrain],
  chain: [chainFields, chain],
}

export const machineKinds = Object.keys(machines)

export function machined(shape: unknown, phase: number): ((shape: unknown, emit: Emit) => void) | undefined {
  if (typeof shape !== "object" || shape === null || Array.isArray(shape)) return undefined
  const kind = (shape as Shape).kind
  if (typeof kind !== "string" || !Object.hasOwn(machines, kind)) return undefined
  const [known, build] = machines[kind]!
  return (raw, emit) => {
    const given = raw as Shape
    const stray = Object.keys(given).find((key) => key !== "kind" && !known.includes(key))
    if (stray !== undefined) refuse(`a ${kind} takes ${known.join(", ")}, not ${stray}`)
    build(given, emit, phase)
  }
}
