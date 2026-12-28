import { hexOf } from "../../packages/film/src/flat/hex.ts"
import { painterOf } from "../../packages/film/src/flat/painter.ts"
import type { FlatShot } from "../../packages/film/src/flat/shot.ts"
import { openTypeface } from "../../packages/film/src/flat/typeface.ts"
import { layer } from "../../packages/film/src/testing/flat-film.ts"

const size = { w: 960, h: 540 }
const paint = (shade: number) => ({ kind: "solid", color: hexOf([shade, shade, shade]), opacity: 1 }) as const
const [ink, white] = [paint(0), paint(255)]
const empty = { id: "edges", beats: 8, size, camera: [], motion: {} } as const
const card = layer("card", [700, 100, 200, 200], {
  clip: true,
  radius: [20, 20, 20, 20],
  children: [layer("inside", [-50, -50, 300, 300], { fills: [white] })],
})
const tools = {
  sheet: (width: number, height: number) => new OffscreenCanvas(width, height),
  path: (d?: string) => new Path2D(d),
}

async function painted(
  shot: FlatShot,
  during: { readonly open: number; readonly close: number; readonly most: number },
) {
  const assets = { typeface: await openTypeface(new Map()), pictures: () => undefined, icons: () => undefined }
  const pen = new OffscreenCanvas(size.w, size.h).getContext("2d")!
  painterOf(shot, tools, assets).draw(pen, { width: size.w, height: size.h }, during)
  return pen
}

async function softPixels(most: number) {
  const shot: FlatShot = { ...empty, ground: ink, layers: [card] }
  const pen = await painted(shot, { open: 1, close: 1.02, most })
  const { x, y } = card.box
  return pen.getImageData(x, y, 20, 20).data.filter((each, at) => at % 4 === 0 && each > 0 && each < 255).length
}

const red = { kind: "solid", color: hexOf([255, 0, 0]), opacity: 1 } as const

async function groundThroughCard(how: "slides" | "turned") {
  const box = [0, 0, 300, 300] as const
  const top = [40, 40, 0, 0] as const
  const screen =
    how === "slides"
      ? layer("screen", box, { fills: [white] })
      : layer("screen", box, {
          fills: [white],
          radius: top,
          box: { x: 0, y: 0, w: 300, h: 300, rotation: 180, flipH: false, flipV: false },
        })
  const shot: FlatShot = {
    ...empty,
    ground: red,
    layers: [
      layer("card", [100, 100, 300, 300], {
        clip: true,
        fills: [white],
        ...(how === "turned" && { radius: top }),
        children: [screen],
      }),
    ],
    motion:
      how === "slides"
        ? {
            screen: [
              {
                keys: [
                  { at: 1, x: 0 },
                  { at: 1.5, x: 300, ease: "even" },
                ],
              },
            ],
          }
        : {},
  }
  let most = 0
  for (const middle of [0.98, 1, 1.02, 1.04]) {
    const pen = await painted(shot, { open: middle - 0.04, close: middle + 0.04, most: 64 })
    for (const [x, y] of [
      [104, 250],
      [102, 398],
      [397, 397],
    ] as const)
      most = Math.max(most, 255 - pen.getImageData(x, y, 1, 1).data[1]!)
  }
  return most
}

export const liveTries = { softPixels, groundThroughCard }
Object.assign(window, { filmTries: liveTries })
