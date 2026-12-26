import type { Resolved } from "@airdesign/doom"
import type { Brush, Tools } from "./brush.js"
import type { Picture } from "./fills.js"

export type Shape = readonly [string, Readonly<Record<string, unknown>>, (readonly Shape[])?]
export type Icon = { readonly shapes: readonly Shape[] } | { readonly picture: Picture }
export type Icons = (name: string, tint: string | undefined) => Icon | undefined

const view = 24

function pathOf([tag, given]: Shape): string {
  const at = (name: string) => Number(given[name] ?? 0)
  const words = (name: string) => (typeof given[name] === "string" ? given[name] : "")
  const round = (cx: number, cy: number, rx: number, ry: number) => {
    const arc = `a${String(rx)} ${String(ry)} 0 1 0`
    return `M${String(cx - rx)} ${String(cy)}${arc} ${String(2 * rx)} 0${arc} ${String(-2 * rx)} 0Z`
  }
  if (tag === "path") return words("d")
  if (tag === "line") return `M${String(at("x1"))} ${String(at("y1"))}L${String(at("x2"))} ${String(at("y2"))}`
  if (tag === "circle") return round(at("cx"), at("cy"), at("r"), at("r"))
  if (tag === "ellipse") return round(at("cx"), at("cy"), at("rx"), at("ry"))
  if (tag === "polyline" || tag === "polygon") return `M${words("points")}${tag === "polygon" ? "Z" : ""}`
  if (tag !== "rect") return ""
  const [x, y, w, h] = [at("x"), at("y"), at("width"), at("height")]
  const r = Math.min(Number(given["rx"] ?? given["ry"] ?? 0), w / 2, h / 2)
  const corner = (dx: number, dy: number) => `a${String(r)} ${String(r)} 0 0 1 ${String(dx)} ${String(dy)}`
  return `M${String(x + r)} ${String(y)}h${String(w - 2 * r)}${corner(r, r)}v${String(h - 2 * r)}${corner(-r, r)}h${String(2 * r - w)}${corner(-r, -r)}v${String(2 * r - h)}${corner(r, -r)}Z`
}

export function paintIcon(
  brush: Brush,
  { path }: Tools,
  icons: Icons,
  { geometry, box, strokes, stroke }: Resolved,
  draw: (d: string) => string,
) {
  if (geometry?.kind !== "icon") return
  const [paint] = strokes
  const solid = paint?.kind === "solid" ? paint : undefined
  const icon = icons(geometry.name, solid?.color)
  if (icon === undefined) return
  const side = Math.min(box.w, box.h)
  brush.save()
  brush.globalAlpha *= solid?.opacity ?? 1
  if ("picture" in icon) {
    const { source, width, height } = icon.picture
    const scale = Math.min(box.w / width, box.h / height)
    brush.imageSmoothingQuality = "high"
    brush.drawImage(source, (box.w - width * scale) / 2, (box.h - height * scale) / 2, width * scale, height * scale)
  } else if (solid !== undefined && side > 0) {
    const unit = side / view
    brush.transform(unit, 0, 0, unit, (box.w - side) / 2, (box.h - side) / 2)
    brush.strokeStyle = solid.color
    brush.lineWidth = (stroke?.weight ?? 2) / unit
    brush.lineCap = "round"
    brush.lineJoin = "round"
    brush.setLineDash([])
    for (const shape of icon.shapes) brush.stroke(path(draw(pathOf(shape))))
  }
  brush.restore()
}
