import { applyMatrix, type Hex, invertMatrix, type Point } from "@airdesign/doom"
import type { Library } from "./library.js"
import { type PdfObjects, type Ref, refText } from "./objects.js"

export type Matrix = readonly [number, number, number, number, number, number]

export type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const edgeRoom = 8
const pixelGrid = 12
const farthest = 1e9

const gridBelow = (at: number) => Math.floor(at / pixelGrid) * pixelGrid
const gridAbove = (at: number) => Math.ceil(at / pixelGrid) * pixelGrid

export function strokedArea({ x, y, w, h }: Area, weight: number, [, , , , dx, dy]: Matrix): Area {
  const room = 2 * weight + edgeRoom
  const low = (edge: number, shift: number) => gridBelow(edge - room + shift) - shift
  const high = (edge: number, shift: number) => gridAbove(edge + room + shift) - shift
  const left = low(x, dx)
  const top = low(y, dy)
  return { x: left, y: top, w: high(x + w, dx) - left, h: high(y + h, dy) - top }
}

export const num = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000
  return rounded === 0 ? "0" : String(rounded)
}

export const cornersOf = ({ x, y, w, h }: Area): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]

export function around(points: readonly Point[]): Area {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function areaInside(area: Area, matrix: Matrix): Area | undefined {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = matrix.map((value) => Number(num(value)))
  const back = invertMatrix([a, b, c, d, e, f])
  const inside = around(cornersOf(area).map((corner) => applyMatrix(back, corner)))
  return Object.values(inside).every((side) => Math.abs(side) < farthest) ? inside : undefined
}

export function boxArea(w: number, h: number, matrix: Matrix): Area | undefined {
  const box = around(cornersOf({ x: 0, y: 0, w, h }).map((corner) => applyMatrix(matrix, corner)))
  const x = gridBelow(box.x - edgeRoom)
  const y = gridBelow(box.y - edgeRoom)
  const onGrid = { x, y, w: gridAbove(box.x + box.w + edgeRoom) - x, h: gridAbove(box.y + box.h + edgeRoom) - y }
  return areaInside(onGrid, matrix)
}

const channel = (hex: Hex, at: number) => num(Number.parseInt(hex.slice(at, at + 2), 16) / 255)
export const rgb = (hex: Hex): string => `${channel(hex, 1)} ${channel(hex, 3)} ${channel(hex, 5)}`

export class Resources {
  private readonly states = new Map<string, string>()
  private readonly xobjects = new Map<Ref, string>()
  private readonly shadings = new Map<Ref, string>()
  private readonly fonts = new Map<Ref, string>()
  private readonly everywhere: Area
  readonly objects: PdfObjects
  readonly library: Library
  readonly ref: Ref

  constructor(library: Library, extent: number) {
    this.library = library
    this.objects = library.objects
    this.everywhere = { x: -extent, y: -extent, w: 2 * extent, h: 2 * extent }
    this.ref = this.objects.ref()
  }

  state(dict: string): string {
    const known = this.states.get(dict)
    if (known !== undefined) return known
    const name = `/G${String(this.states.size)}`
    this.states.set(dict, name)
    return name
  }

  alpha(fill: number, stroke: number): string {
    return this.state(`/ca ${num(fill)} /CA ${num(stroke)}`)
  }

  xobject(ref: Ref): string {
    return named(this.xobjects, ref, "X")
  }

  tint(width: number, height: number, hex: Hex, alpha: Uint8Array): string {
    const size = `/Width ${String(width)} /Height ${String(height)} /BitsPerComponent 8 /Interpolate true`
    const mask = this.objects.ref()
    this.objects.stream(mask, `/Type /XObject /Subtype /Image ${size} /ColorSpace /DeviceGray`, alpha)
    const color = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))
    const pixels = new Uint8Array(width * height * 3)
    pixels.set(color)
    for (let filled = 3; filled < pixels.length; filled *= 2) pixels.copyWithin(filled, 0, filled)
    const image = this.objects.ref()
    this.objects.stream(
      image,
      `/Type /XObject /Subtype /Image ${size} /ColorSpace /DeviceRGB /SMask ${refText(mask)}`,
      pixels,
    )
    return this.xobject(image)
  }

  shading(ref: Ref): string {
    return named(this.shadings, ref, "Sh")
  }

  font(ref: Ref): string {
    return named(this.fonts, ref, "F")
  }

  private form(content: Content, group: string, area: Area): Ref {
    const ref = this.objects.ref()
    const box = [area.x, area.y, area.x + area.w, area.y + area.h].map(num).join(" ")
    this.objects.stream(
      ref,
      `/Type /XObject /Subtype /Form /BBox [${box}] /Group << /S /Transparency${group} >> /Resources ${refText(this.ref)}`,
      content.text(),
    )
    return ref
  }

  group(content: Content, area = this.everywhere): string {
    return this.xobject(this.form(content, "", area))
  }

  softMask(kind: "Alpha" | "Luminosity", content: Content, area = this.everywhere): string {
    const form = this.form(content, kind === "Luminosity" ? " /CS /DeviceRGB" : "", area)
    return this.state(`/SMask << /Type /Mask /S /${kind} /G ${refText(form)} >>`)
  }

  write(): void {
    const states = [...this.states].map(([key, name]) => `${name} << /Type /ExtGState ${key} >>`).join(" ")
    const list = (names: Map<Ref, string>) => [...names].map(([ref, name]) => `${name} ${refText(ref)}`).join(" ")
    this.objects.put(
      this.ref,
      `<< /ExtGState << ${states} >> /XObject << ${list(this.xobjects)} >> /Shading << ${list(this.shadings)} >> /Font << ${list(this.fonts)} >> >>`,
    )
  }
}

function named(names: Map<Ref, string>, ref: Ref, prefix: string): string {
  const known = names.get(ref)
  if (known !== undefined) return known
  const name = `/${prefix}${String(names.size)}`
  names.set(ref, name)
  return name
}

export class Content {
  private readonly ops: string[] = []
  readonly resources: Resources

  constructor(resources: Resources) {
    this.resources = resources
  }

  op(text: string): this {
    this.ops.push(text)
    return this
  }

  transform([a, b, c, d, e, f]: Matrix): this {
    if (a === 1 && b === 0 && c === 0 && d === 1 && e === 0 && f === 0) return this
    return this.op(`${num(a)} ${num(b)} ${num(c)} ${num(d)} ${num(e)} ${num(f)} cm`)
  }

  saved(paint: () => void): this {
    this.op("q")
    paint()
    return this.op("Q")
  }

  alpha(fill: number, stroke = fill): this {
    return fill === 1 && stroke === 1 ? this : this.op(`${this.resources.alpha(fill, stroke)} gs`)
  }

  fillColor(hex: Hex): this {
    return this.op(`${rgb(hex)} rg`)
  }

  strokeColor(hex: Hex): this {
    return this.op(`${rgb(hex)} RG`)
  }

  group(opacity: number, paint: (inner: Content) => void, area?: Area): this {
    const inner = new Content(this.resources)
    paint(inner)
    return this.saved(() => this.alpha(opacity).op(`${this.resources.group(inner, area)} Do`))
  }

  text(): string {
    return this.ops.join("\n")
  }
}
