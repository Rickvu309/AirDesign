import type { Hex } from "@airdesign/doom"
import { type PdfObjects, type Ref, refText } from "./objects.js"

export type Matrix = readonly [number, number, number, number, number, number]

export const num = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000
  return rounded === 0 ? "0" : String(rounded)
}

const channel = (hex: Hex, at: number) => num(Number.parseInt(hex.slice(at, at + 2), 16) / 255)
export const rgb = (hex: Hex): string => `${channel(hex, 1)} ${channel(hex, 3)} ${channel(hex, 5)}`

export class Resources {
  private readonly states = new Map<string, string>()
  private readonly forms: string[] = []
  private readonly extent: number
  readonly objects: PdfObjects
  readonly ref: Ref

  constructor(objects: PdfObjects, extent: number) {
    this.objects = objects
    this.extent = extent
    this.ref = objects.ref()
  }

  alpha(fill: number, stroke: number): string {
    const key = `/ca ${num(fill)} /CA ${num(stroke)}`
    const known = this.states.get(key)
    if (known !== undefined) return known
    const name = `/G${String(this.states.size)}`
    this.states.set(key, name)
    return name
  }

  group(content: Content): string {
    const ref = this.objects.ref()
    const name = `/X${String(this.forms.length)}`
    this.forms.push(`${name} ${refText(ref)}`)
    const e = num(this.extent)
    this.objects.stream(
      ref,
      `/Type /XObject /Subtype /Form /BBox [-${e} -${e} ${e} ${e}] /Group << /S /Transparency >> /Resources ${refText(this.ref)}`,
      content.text(),
    )
    return name
  }

  write(): void {
    const states = [...this.states].map(([key, name]) => `${name} << /Type /ExtGState ${key} >>`).join(" ")
    this.objects.put(this.ref, `<< /ExtGState << ${states} >> /XObject << ${this.forms.join(" ")} >> >>`)
  }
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

  group(opacity: number, paint: (inner: Content) => void): this {
    const inner = new Content(this.resources)
    paint(inner)
    return this.saved(() => this.alpha(opacity).op(`${this.resources.group(inner)} Do`))
  }

  text(): string {
    return this.ops.join("\n")
  }
}
