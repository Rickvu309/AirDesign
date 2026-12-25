import { PlaneGeometry, type Color } from "three"
import { swagFragment, swagVertex, velvetFragment, velvetVertex } from "./cloth-art"
import { backVelvet, frontVelvet } from "./colors-art"
import { addMesh, tone, type House } from "./set"

export type Cloth = { readonly open: { value: number }; readonly billow: { value: number } }

type Drape = {
  readonly side: number
  readonly z: number
  readonly wide: number
  readonly tint: Color
  readonly cloth: Cloth
}

const sides = [-1, 1]

export function hangCloth(house: House): Cloth {
  const { paint, half, stage, tall, lite } = house
  const velvet = ({ side, z, wide, tint, cloth }: Drape) =>
    addMesh(
      new PlaneGeometry(1, 1, lite ? 200 : 360, 36),
      paint(velvetVertex, velvetFragment, {
        ...cloth,
        side: { value: side },
        wide: { value: wide },
        z0: { value: z },
        tint: { value: tint },
      }),
      stage,
    )
  const main: Cloth = { open: { value: 0 }, billow: { value: 0 } }
  for (const side of sides) velvet({ side, z: 0, wide: half + 0.35, tint: tone(frontVelvet, 0.95), cloth: main })
  for (const [at, z] of [-2.9, -4.9].entries())
    for (const side of sides)
      velvet({
        side,
        z,
        wide: half + 0.5 + at * 0.1,
        tint: tone(backVelvet, 0.7),
        cloth: { open: { value: 0.93 - at * 0.02 }, billow: { value: 0 } },
      })
  addMesh(
    new PlaneGeometry(1, 1, 260, 24),
    paint(swagVertex, swagFragment, {
      wide: { value: half },
      top: { value: tall ? 8.3 : 6.35 },
      drop: { value: tall ? 1.35 : 0.98 },
      swags: { value: tall ? 3 : 5 },
    }),
    stage,
  )
  return main
}
