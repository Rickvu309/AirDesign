import type { Kit } from "../../../parts/index.js"

const steps = [
  "{sizing.standaloneFill.most}",
  "{sizing.standaloneFill.more}",
  "{sizing.standaloneFill.some}",
  "{sizing.standaloneFill.least}",
] as const

function grownKit(kit: Kit, grown: ReadonlySet<string>, scale: number): Kit {
  return {
    ...kit,
    number: (reference) => (grown.has(reference) ? Math.round(kit.number(reference) * scale) : kit.number(reference)),
  }
}

export function grownKits(kit: Kit, grown: readonly `{${string}}`[]): readonly Kit[] {
  const named = new Set<string>(grown)
  return steps.map((step) => grownKit(kit, named, kit.number(step)))
}
