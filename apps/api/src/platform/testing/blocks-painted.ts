import { blocks, formats, type Need } from "@airdesign/taste"
import { expect, it } from "vitest"
import { type Finding, findingsAt, looks, message, paintedSweep } from "./painted-sweep.js"

const filesByNeed: Record<Need, number> = { compare: 5, explain: 8, plan: 5, prove: 6, show: 4, state: 3 }
const maxBlocksPerFile = 12

export function testPaintedBlocks(need: Need, file = 1): void {
  const cases = blocks().filter((entry) => entry.need === need)
  const files = filesByNeed[need]
  if (cases.length > files * maxBlocksPerFile) throw new Error(`Split the painted ${need} sweep into more files`)
  it.for(cases.filter((_, index) => (index % files) + 1 === file))(
    "paints $name and each named variant at minimum, default and one-and-a-half size with offline fonts",
    { timeout: 60_000 },
    async ({ name }, { annotate }) => {
      expect(await paintedSweep(name, annotate)).toEqual([])
    },
  )
}

export function testPaintedPositioningMap(): void {
  it("keeps the number and unit together in the positioning map key", async () => {
    const focal = "Cadillac Lyriq (19 kW charge)"
    const props = {
      focal,
      items: [
        [focal, 303, 7],
        ["Mini Countryman SE", 212, 8],
        ["Chevrolet Equinox EV", 307, 9],
        ["Toyota bZ4X", 222, 10],
        ["Tesla Model Y", 311, 11],
        ["Nissan Ariya", 272, 12],
      ],
    }
    const findings: Finding[] = []
    for (const { style, theme } of looks) {
      const format = formats[0]!
      const label = `positioning-map / ${style} / ${format.name}`
      findings.push(...(await findingsAt({ name: "positioning-map", theme, format, label, input: props })).findings)
    }
    expect(findings.filter(({ text }) => text.startsWith("splits ")).map(message)).toEqual([])
  })
}
