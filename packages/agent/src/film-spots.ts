import * as doom from "@airdesign/doom"

import type { OperationContext } from "./operation.js"

type Point = { readonly x: number; readonly y: number }
export type Spot = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly middle: Point
  readonly turn: number
  readonly wide: number
  readonly high: number
}
export function turned({ x, y }: Point, degrees: number): Point {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

export async function spotsOf(at: OperationContext, layers: readonly doom.NodeId[]): Promise<readonly Spot[]> {
  const slides = new Set(layers.flatMap((id) => doom.slideOf(at.view, id) ?? []))
  const { boxes } = await at.laid([...slides])
  const boxOf = (id: doom.NodeId) => boxes?.get(id) ?? doom.propOf(at.view.nodes.get(id), "box")
  return layers.map((layer) => {
    const { w = 0, h = 0 } = boxOf(layer) ?? {}
    let points: readonly Point[] = [
      { x: w / 2, y: h / 2 },
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: 0, y: h },
      { x: w, y: h },
    ]
    let turn = 0
    for (let id: doom.NodeId | undefined = layer; id !== undefined; id = doom.parentOf(at.view.nodes.get(id))?.id) {
      const box = boxOf(id)
      if (box === undefined) continue
      const { rotation = 0 } = doom.propOf(at.view.nodes.get(id), "box") ?? {}
      const [across, down] = [box.w / 2, box.h / 2]
      points = points.map(({ x, y }) => {
        const point = turned({ x: x - across, y: y - down }, rotation)
        return { x: point.x + across + box.x, y: point.y + down + box.y }
      })
      if (id !== layer) turn += rotation
    }
    const [middle, ...corners] = points as [Point, ...Point[]]
    const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)]
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, middle, turn, wide: w, high: h }
  })
}
