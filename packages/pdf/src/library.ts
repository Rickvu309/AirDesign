import * as doom from "@airdesign/doom"
import type { PdfIcon, PdfInput } from "./input.js"
import { isJpeg, type Jpeg, readJpeg } from "./jpeg.js"
import { kindIcons } from "./kind-paint.js"
import { type PdfObjects, type Ref, refText } from "./objects.js"
import { decodePng, filtered, isPng, type Pixels } from "./pixels.js"
import type { SvgArt } from "./svg-art.js"
import { parseSvg } from "./svg-xml.js"

type ImagePaint = Extract<doom.ResolvedPaint, { kind: "image" }>
type Filters = ImagePaint["filters"]
type Written = { readonly ref: Ref; readonly width: number; readonly height: number }

export type Picture = { readonly width: number; readonly height: number } & (
  | { readonly kind: "jpeg"; readonly bytes: Uint8Array; readonly jpeg: Jpeg; readonly pixels?: Pixels }
  | { readonly kind: "pixels"; readonly pixels: Pixels }
  | { readonly kind: "written"; readonly ref: Ref }
  | { readonly kind: "svg"; readonly art: SvgArt }
)

const rasterScale = 4

type Need = { w: number; h: number; filtered: boolean }

const iconKey = (name: string, tint: doom.Hex | undefined) => `${name} ${tint ?? ""}`

function gather(
  nodes: readonly doom.Resolved[],
  needs: Map<string, Need>,
  icons: Map<string, [string, doom.Hex | undefined]>,
) {
  for (const node of nodes) {
    noteFills(node.fills, node.box, needs)
    for (const [name, tint] of kindIcons(node)) icons.set(iconKey(name, tint), [name, tint])
    gather(node.children, needs, icons)
  }
}

function noteFills(paints: readonly doom.ResolvedPaint[], box: { w: number; h: number }, needs: Map<string, Need>) {
  for (const paint of paints) {
    if (paint.kind !== "image") continue
    const need = needs.get(paint.asset) ?? { w: 0, h: 0, filtered: false }
    needs.set(paint.asset, {
      w: Math.max(need.w, box.w),
      h: Math.max(need.h, box.h),
      filtered: need.filtered || paint.filters !== undefined,
    })
  }
}

async function loadPicture(bytes: Uint8Array, need: Need, input: PdfInput): Promise<Picture | undefined> {
  const decode = input.decode
  if (isJpeg(bytes)) {
    const jpeg = readJpeg(bytes)
    if (jpeg !== undefined) {
      const turned = jpeg.orientation >= 5
      const pixels = need.filtered ? await decode?.(bytes, undefined) : undefined
      return {
        kind: "jpeg",
        bytes,
        jpeg,
        width: turned ? jpeg.height : jpeg.width,
        height: turned ? jpeg.width : jpeg.height,
        ...(pixels === undefined ? {} : { pixels }),
      }
    }
  }
  if (isPng(bytes)) {
    const pixels = await decodePng(bytes).catch(() => decode?.(bytes, undefined))
    return pixels === undefined ? undefined : { kind: "pixels", pixels, width: pixels.width, height: pixels.height }
  }
  const svg = parseSvg(bytes)
  if (svg !== undefined) {
    const { width, height } = svg
    if (svg.uncovered.length === 0) return { kind: "svg", art: svg.art, width, height }
    const fit = Math.max(need.w / width, need.h / height, 1) * rasterScale
    const pixels = await decode?.(bytes, { w: Math.ceil(width * fit), h: Math.ceil(height * fit) })
    return pixels === undefined ? undefined : { kind: "pixels", pixels, width, height }
  }
  const pixels = await decode?.(bytes, undefined)
  return pixels === undefined ? undefined : { kind: "pixels", pixels, width: pixels.width, height: pixels.height }
}

export function writeImage(objects: PdfObjects, ref: Ref, { width, height, rgba }: Pixels, smooth: boolean): void {
  const rgb = new Uint8Array(width * height * 3)
  const alpha = new Uint8Array(width * height)
  let opaque = true
  for (let at = 0; at < width * height; at += 1) {
    rgb[at * 3] = rgba[at * 4]!
    rgb[at * 3 + 1] = rgba[at * 4 + 1]!
    rgb[at * 3 + 2] = rgba[at * 4 + 2]!
    alpha[at] = rgba[at * 4 + 3]!
    if (alpha[at] !== 255) opaque = false
  }
  const size = `/Width ${String(width)} /Height ${String(height)} /BitsPerComponent 8${smooth ? " /Interpolate true" : ""}`
  let mask = ""
  if (!opaque) {
    const soft = objects.ref()
    objects.stream(soft, `/Type /XObject /Subtype /Image ${size} /ColorSpace /DeviceGray`, alpha)
    mask = ` /SMask ${refText(soft)}`
  }
  objects.stream(ref, `/Type /XObject /Subtype /Image ${size} /ColorSpace /DeviceRGB${mask}`, rgb)
}

export class Library {
  readonly objects: PdfObjects
  private readonly pictures: ReadonlyMap<string, Picture>
  private readonly icons: ReadonlyMap<string, PdfIcon | null>
  private readonly images = new Map<string, Ref>()

  constructor(objects: PdfObjects, pictures: ReadonlyMap<string, Picture>, icons: ReadonlyMap<string, PdfIcon | null>) {
    this.objects = objects
    this.pictures = pictures
    this.icons = icons
  }

  picture(asset: string): Picture | undefined {
    return this.pictures.get(asset)
  }

  icon(name: string, tint: doom.Hex | undefined): PdfIcon | null {
    return this.icons.get(iconKey(name, tint)) ?? null
  }

  image(asset: string, filters: Filters): Ref | undefined {
    const picture = this.pictures.get(asset)
    if (picture === undefined || picture.kind === "svg") return undefined
    if (picture.kind === "written") return picture.ref
    const pixels = picture.pixels
    const key = pixels === undefined || filters === undefined ? asset : `${asset} ${JSON.stringify(filters)}`
    const known = this.images.get(key)
    if (known !== undefined) return known
    const ref = this.objects.ref()
    if (picture.kind === "jpeg" && (pixels === undefined || filters === undefined)) {
      const { width, height, components, inverted } = picture.jpeg
      const space = components === 1 ? "DeviceGray" : components === 4 ? "DeviceCMYK" : "DeviceRGB"
      this.objects.encoded(
        ref,
        `/Type /XObject /Subtype /Image /Width ${String(width)} /Height ${String(height)} /ColorSpace /${space} /BitsPerComponent 8${inverted ? " /Decode [1 0 1 0 1 0 1 0]" : ""}`,
        "/DCTDecode",
        picture.bytes,
      )
    } else writeImage(this.objects, ref, filtered(pixels!, filters), false)
    this.images.set(key, ref)
    return ref
  }
}

export async function loadLibrary(
  objects: PdfObjects,
  input: PdfInput,
  soft: ReadonlyMap<string, Written>,
): Promise<Library> {
  const needs = new Map<string, Need>()
  const wanted = new Map<string, [string, doom.Hex | undefined]>()
  for (const slide of input.slides) {
    noteFills(slide.background, input.size, needs)
    gather(slide.nodes, needs, wanted)
  }
  const pictures = new Map<string, Picture>()
  const icons = new Map<string, PdfIcon | null>()
  await Promise.all([
    ...[...needs].map(async ([asset, need]) => {
      const written = soft.get(asset)
      if (written !== undefined) {
        pictures.set(asset, { kind: "written", ...written })
        return
      }
      const bytes = doom.embeddedPng(asset) ?? (await input.asset(asset))
      const picture = bytes === undefined ? undefined : await loadPicture(bytes, need, input)
      if (picture !== undefined) pictures.set(asset, picture)
    }),
    ...[...wanted].map(async ([key, [name, tint]]) => {
      icons.set(key, await input.icon(name, tint))
    }),
  ])
  return new Library(objects, pictures, icons)
}
