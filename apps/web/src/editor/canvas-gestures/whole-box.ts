import { apply, invert, type Matrix, type Placed, type Point } from "@/editing/slide-geometry"

type Put = { readonly center: Point; readonly w: number; readonly h: number; readonly rotation: number }

function turned({ x, y }: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

export function wholeBox(
  { matrix, node, whole }: Placed,
  within: Matrix,
  put: Put,
  changed: { readonly w: boolean; readonly h: boolean },
): Put {
  if (whole === undefined) return put
  const middleOf = (at: Matrix, { w, h }: { readonly w: number; readonly h: number }) =>
    apply(invert(within), apply(at, { x: w / 2, y: h / 2 }))
  const [framed, all] = [middleOf(matrix, node.box), middleOf(whole.matrix, whole.node.box)]
  const off = turned({ x: framed.x - all.x, y: framed.y - all.y }, -whole.node.box.rotation)
  const { x, y } = turned({ x: changed.w ? 0 : off.x, y: changed.h ? 0 : off.y }, put.rotation)
  return {
    center: { x: put.center.x - x, y: put.center.y - y },
    w: changed.w ? put.w : whole.node.box.w,
    h: changed.h ? put.h : whole.node.box.h,
    rotation: put.rotation,
  }
}
