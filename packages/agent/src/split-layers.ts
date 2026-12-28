import * as doom from "@airdesign/doom"

import type { PhotoSplit, SplitPart } from "./deck-host.js"
import { isLeftOut, type SplitLayer } from "./split-groups.js"

export type Split = Omit<Extract<PhotoSplit, { readonly ok: true }>, "layers"> & {
  readonly layers: readonly SplitLayer[]
}
type Shape = Extract<SplitPart, { kind: "shape" }>
type Words = Extract<SplitPart, { kind: "words" }>
type Picture = Extract<SplitPart, { kind: "picture" }>
type Rgb = readonly number[]
type Spot = { readonly x: number; readonly y: number; readonly scale: number }

const softness = 1.4
const centred = 1.5
const inMiddle = new Set(["button", "tag"])

export const hex = (rgb: Rgb): doom.Hex =>
  `#${rgb
    .map((each) =>
      Math.min(255, Math.max(0, Math.round(each)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`
const fine = (value: number) => Math.round(value * 1_000) / 1_000

const boxAt = ({ x, y, w, h }: Shape["box"], { x: left, y: top, scale }: Spot): doom.Props["box"] => ({
  x: fine((x - left) * scale),
  y: fine((y - top) * scale),
  w: fine(w * scale),
  h: fine(h * scale),
  rotation: 0,
  flipH: false,
  flipV: false,
})

function paintOf({ fill, box }: Shape): doom.Paint {
  if (fill.kind === "flat") return { kind: "solid", color: hex(fill.rgb) }
  const { at, across, down } = fill
  const steep = (part: number) => Math.hypot(across[part]!, down[part]!)
  const most = [0, 1, 2].reduce((best, part) => (steep(part) > steep(best) ? part : best), 0)
  const [right, low] = [across[most]! / steep(most), down[most]! / steep(most)]
  const long = Math.abs(box.w * right) + Math.abs(box.h * low)
  const [x, y] = [box.x + box.w / 2, box.y + box.h / 2]
  const colour = (share: number) => {
    const off = (share - 0.5) * long
    return hex(at.map((each, part) => each + across[part]! * (x + off * right) + down[part]! * (y + off * low)))
  }
  return {
    kind: "gradient",
    shape: "linear",
    angle: (Math.round((Math.atan2(low, right) * 1_800) / Math.PI + 3_600) / 10) % 360,
    stops: [0, 1].map((share) => ({ at: share, color: colour(share) })),
  }
}

export function shapeLook(shape: Shape, scale: number): Partial<doom.Props> {
  const { radius, edge, shade } = shape
  const [first] = radius
  const corners = radius.map((each) => fine(each * scale)) as unknown as doom.Props["radius"]
  return {
    fills: [paintOf(shape)],
    radius: radius.every((each) => each === first) ? fine(first * scale) : corners,
    ...(edge === null
      ? {}
      : {
          strokes: [{ kind: "solid", color: hex(edge.rgb) }],
          stroke: { weight: fine(edge.thick * scale), align: "inside", dash: edge.dashed ? "dash" : "solid" },
        }),
    ...(shade === null
      ? {}
      : {
          effects: [
            {
              kind: "dropShadow",
              color: hex(shade.rgb),
              opacity: fine(shade.strength),
              x: 0,
              y: fine(shade.down * scale),
              blur: fine(shade.blur * softness * scale),
              spread: 0,
            },
          ],
        }),
  }
}

function wordsLook(words: Words, spot: Spot, holder: Shape | undefined): Partial<doom.Props> {
  const { text, family, weight, ascent, descent, tracking, pitch, baseline, color, box } = words
  const { scale } = spot
  const size = fine(words.size * scale)
  const lineHeight = fine(pitch / words.size)
  const lines = text.split("\n")
  const high = size * lineHeight
  const top = (baseline - spot.y) * scale - doom.lineBaseline([{ size, ascent, descent }], high)
  const middle = box.x + box.w / 2
  const off = holder === undefined ? Infinity : Math.abs(middle - holder.box.x - holder.box.w / 2)
  const center = holder !== undefined && inMiddle.has(holder.role) && lines.length === 1 && off < centred
  const wide = center ? 2 * Math.min(middle - holder.box.x, holder.box.x + holder.box.w - middle) : box.w
  const left = center ? middle - wide / 2 + tracking / 2 : box.x
  return {
    box: {
      ...boxAt({ x: left, y: 0, w: wide, h: 0 }, spot),
      y: fine(top),
      h: fine(high * lines.length),
    },
    text: {
      chars: text,
      spans: [
        {
          end: text.length,
          ...doom.storedFace(family, weight),
          size,
          color: hex(color),
          ...(Math.abs(tracking * scale) < 0.005 ? {} : { tracking: fine(tracking * scale) }),
        },
      ],
      paras: lines.map(() => ({ lineHeight, ...(center ? { align: "center" as const } : {}) })),
      style: "body",
      resize: center ? "height" : "widthAndHeight",
      alignV: "top",
      wrap: "none",
    },
  }
}

const pictureLook = ({ sheet, crop }: Picture): Partial<doom.Props> => ({
  fills: [{ kind: "image", asset: sheet, fit: "crop", crop }],
})

export function layersIn({ layers }: Split, spot: Spot, parent: number): doom.TreeNode[] {
  const holder = layers.find((layer): layer is Shape => layer.id === parent && layer.kind === "shape")
  return layers
    .filter((layer) => layer.parent === parent)
    .map((layer): doom.TreeNode => {
      const { name, box } = layer
      const placed = { box: boxAt(box, spot), geometry: { kind: "rect" as const } }
      if (layer.kind === "picture") return { type: "shape", name, props: { ...placed, ...pictureLook(layer) } }
      if (layer.kind === "words")
        return { type: "shape", name, props: { ...placed, ...wordsLook(layer, spot, holder) } }
      const children = layersIn({ layers } as Split, { ...spot, x: box.x, y: box.y }, layer.id)
      if (layer.kind === "group")
        return { type: "frame", name, props: { box: placed.box, ...(isLeftOut(layer) && { hidden: true }) }, children }
      const look = shapeLook(layer, spot.scale)
      if (children.length === 0) return { type: "shape", name, props: { ...placed, ...look } }
      return { type: "frame", name, props: { box: placed.box, ...look }, children }
    })
}
