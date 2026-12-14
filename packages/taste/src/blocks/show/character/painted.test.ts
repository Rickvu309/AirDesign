import { expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"

const neutral = styles.find(({ id }) => id === "neutral")!.theme
const size = formats[0]!.size
const room = { w: 400, h: 220 }

const points = (shot: string) =>
  [
    ...JSON.stringify(block("character", { light: "gate", shot }, { theme: neutral, size, room })).matchAll(
      /"d":"([^"]*)"/g,
    ),
  ]
    .map(([, d]) => d!.match(/[MLCQ]/g)?.length ?? 0)
    .reduce((sum, count) => sum + count, 0)

it("shades a colour eye or mouth crop at bust detail, so the crop draws no more path than the bust", () => {
  const bust = points("bust")
  for (const shot of ["eyes", "mouth"]) expect(points(shot), shot).toBeLessThanOrEqual(bust)
})
