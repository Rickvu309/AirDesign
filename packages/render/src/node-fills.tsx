import * as doom from "@airdesign/doom"
import type { CSSProperties } from "react"
import { withOpacity } from "./node-effects.js"

type Paint = doom.ResolvedPaint
type Gradient = Extract<Paint, { kind: "gradient" }>

type Extent = { readonly w: number; readonly h: number }

export type AssetUrl = (asset: string, shown?: Extent) => string | undefined

export const shownAsset = (assetUrl: AssetUrl, asset: string): string | undefined =>
  doom.embeddedPng(asset) === null ? assetUrl(asset) : asset

const percent = (share: number) => `${String(Math.round(share * 10_000) / 100)}%`

const stopText = (stops: Gradient["stops"]) =>
  stops
    .map(({ at, color, opacity = 1 }) => `${opacity === 1 ? color : withOpacity(color, opacity)} ${percent(at)}`)
    .join(", ")

function radialText({ center, radius }: Gradient): string {
  if (center === undefined && radius === undefined) return "closest-side"
  const { x: cx, y: cy } = center ?? doom.gradientMiddle
  const { x: rx, y: ry } = radius ?? doom.gradientMiddle
  return `${percent(rx)} ${percent(ry)} at ${percent(cx)} ${percent(cy)}`
}

function imageLook(paint: Extract<Paint, { kind: "image" }>, url: string): CSSProperties {
  const filters = paint.filters
  const filter = [
    filters?.exposure === undefined ? "" : `brightness(${String(1 + filters.exposure)})`,
    filters?.contrast === undefined ? "" : `contrast(${String(1 + filters.contrast)})`,
    filters?.saturation === undefined ? "" : `saturate(${String(1 + filters.saturation)})`,
  ]
    .filter((part) => part !== "")
    .join(" ")
  const base: CSSProperties = {
    backgroundImage: `url("${url}")`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: "center",
    ...(filter === "" ? {} : { filter }),
  }
  if (paint.fit === "fit") return { ...base, backgroundSize: "contain" }
  if (paint.fit === "tile") return { ...base, backgroundRepeat: "repeat", backgroundSize: "auto" }
  if (paint.fit === "crop" && paint.crop !== undefined) {
    const { x, y, w, h } = paint.crop
    return {
      ...base,
      backgroundSize: `${String(100 / w)}% ${String(100 / h)}%`,
      backgroundPosition: `${w >= 1 ? 0 : String((x / (1 - w)) * 100)}% ${h >= 1 ? 0 : String((y / (1 - h)) * 100)}%`,
    }
  }
  return { ...base, backgroundSize: "cover" }
}

function recolored(look: CSSProperties, recolor: string): CSSProperties {
  const { backgroundImage, backgroundRepeat, backgroundPosition, backgroundSize } = look
  return {
    backgroundColor: recolor,
    maskImage: backgroundImage,
    maskRepeat: backgroundRepeat,
    maskPosition: backgroundPosition,
    maskSize: backgroundSize,
    WebkitMaskImage: backgroundImage,
    WebkitMaskRepeat: backgroundRepeat,
    WebkitMaskPosition: backgroundPosition,
    WebkitMaskSize: backgroundSize,
  }
}

function shownWhole({ fit, crop }: Extract<Paint, { kind: "image" }>, box: Extent | undefined): Extent | undefined {
  if (fit === "tile" || box === undefined) return undefined
  return fit === "crop" && crop !== undefined ? { w: box.w / crop.w, h: box.h / crop.h } : box
}

export const paintedAsset = (
  paint: Extract<Paint, { kind: "image" }>,
  assetUrl: AssetUrl,
  box?: Extent,
): string | undefined => shownAsset((asset) => assetUrl(asset, shownWhole(paint, box)), paint.asset)

export function paintLook(paint: Paint, assetUrl: AssetUrl, box?: Extent): CSSProperties | null {
  if (paint.kind === "solid") return { background: paint.color }
  if (paint.kind === "gradient")
    return {
      background:
        paint.shape === "radial"
          ? `radial-gradient(${radialText(paint)}, ${stopText(paint.stops)})`
          : `linear-gradient(${String(paint.angle + 90)}deg, ${stopText(paint.stops)})`,
    }
  const url = paintedAsset(paint, assetUrl, box)
  if (url === undefined) return null
  const look = imageLook(paint, url)
  return paint.recolor === undefined ? look : recolored(look, paint.recolor)
}

export function PaintLayers(props: {
  readonly fills: readonly Paint[]
  readonly assetUrl: AssetUrl
  readonly box: Extent
}) {
  return (
    <>
      {props.fills.map((paint, at) => {
        const look = paintLook(paint, props.assetUrl, props.box)
        if (look === null) return null
        return (
          <div
            key={at}
            data-paint={paint.kind}
            style={{
              position: "absolute",
              inset: 0,
              opacity: paint.opacity === 1 ? undefined : paint.opacity,
              ...look,
            }}
          />
        )
      })}
    </>
  )
}
