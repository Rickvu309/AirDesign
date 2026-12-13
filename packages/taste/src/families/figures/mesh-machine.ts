import type { Emit } from "./mesh-math.js"
import { refuse } from "./mesh-math.js"
import { fastener } from "./mesh-fastener.js"
import { gear } from "./mesh-gear.js"
import type { Shape } from "./mesh-machine-kit.js"
import { thread } from "./mesh-thread.js"

const machines: Readonly<
  Record<string, readonly [readonly string[], (shape: Shape, emit: Emit, phase: number) => void]>
> = {
  gear: [["module", "teeth", "width", "bore", "hub", "pressure", "helix"], gear],
  thread: [["size", "diameter", "pitch", "length", "internal", "outside", "hand", "segments"], thread],
  fastener: [["form", "size", "length", "thread", "segments"], fastener],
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
