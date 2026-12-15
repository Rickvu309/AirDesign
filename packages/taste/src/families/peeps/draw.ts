import raw from "./art.json" with { type: "json" }
import { BlockPropertyError, columnFrame, drawBlock, originBox, type LayoutFrame } from "../../tree/index.js"
import { fitPath, packPath, partExtent, pathExtent, unionExtent, type Extent } from "./extent.js"

type Drawn = readonly [string, string | readonly string[], number?]
type Part = { readonly view: readonly [number, number, number, number]; readonly paths: readonly Drawn[] }
type Pose = Part & { readonly kind: "bust" | "sitting" | "standing" | "wide" }
type Spot = readonly [number, number]
type Frame = { readonly canvas: Spot; readonly pose: Spot; readonly head: Spot }
type Parts = Readonly<Record<string, Part>>
type Art = {
  readonly notice: { readonly art: string; readonly by: string; readonly licence: string; readonly source: string }
  readonly anchors: {
    readonly face: Spot
    readonly beard: Spot
    readonly accessory: Spot
    readonly bust: Frame
    readonly sitting: Frame
    readonly standing: Frame
    readonly wide: Frame
  }
  readonly defaults: {
    readonly pose: string
    readonly face: string
    readonly hair: string
    readonly beard: string
    readonly accessory: string
  }
  readonly alias: {
    readonly pose: Readonly<Record<string, string>>
    readonly hair: Readonly<Record<string, string>>
    readonly face: Readonly<Record<string, string>>
    readonly beard: Readonly<Record<string, string>>
    readonly accessory: Readonly<Record<string, string>>
  }
  readonly hair: Parts
  readonly face: Parts
  readonly beard: Parts
  readonly accessory: Parts
  readonly pose: Readonly<Record<string, Pose>>
}

const art = raw as unknown as Art

export type PeepLook = {
  readonly pose: string
  readonly face: string
  readonly hair: string
  readonly beard: string
  readonly accessory: string
  readonly skin: string
  readonly hairInk: string
  readonly clothes: string
  readonly ink: string
  readonly light: string
  readonly flip: string
}

function usable(table: Readonly<Record<string, string>>, parts: Parts) {
  return Object.fromEntries(
    Object.entries(table).filter(([from, to]) => !Object.hasOwn(parts, from) && Object.hasOwn(parts, to)),
  )
}

export function peepChoices() {
  return {
    pose: Object.keys(art.pose),
    face: Object.keys(art.face),
    hair: Object.keys(art.hair),
    beard: Object.keys(art.beard),
    accessory: Object.keys(art.accessory),
    alias: {
      pose: usable(art.alias.pose, art.pose),
      face: usable(art.alias.face, art.face),
      hair: usable(art.alias.hair, art.hair),
      beard: usable(art.alias.beard, art.beard),
      accessory: usable(art.alias.accessory, art.accessory),
    },
    defaults: art.defaults,
  }
}

function tone(value: string, family: string): `{${string}}` {
  if (value.startsWith("{")) return value as `{${string}}`
  return `{${family}.${value}}`
}

function paint(role: string, look: PeepLook): `{${string}}` {
  if (role === "s") return tone(look.skin, "color.peep.skin")
  if (role === "h") return tone(look.hairInk, "color.peep.hair")
  if (role === "c")
    return look.light === "none" ? tone(look.clothes, "color.peep.clothes") : `{color.script.${look.light}.base}`
  if (role === "p") return "{color.peep.paper}"
  if (look.ink.startsWith("{")) return look.ink as `{${string}}`
  return look.ink === "black" ? "{color.script.black}" : "{color.peep.ink}"
}

function placed(x: number, y: number, w: number, h: number, flip: boolean, span: number) {
  const at = flip ? span - (x + w) : x
  const box = { ...originBox(w, h), x: at, y }
  return flip ? { ...box, flipH: true } : box
}

function shapesOf(name: string, part: Part, origin: Spot, scale: number, flip: boolean, span: number, look: PeepLook) {
  const [vx, vy, vw, vh] = part.view
  return part.paths.flatMap((path, index) => {
    const body = path[1]
    const spans = typeof body === "string" ? [body] : [...body]
    const drawn = pathExtent(spans.join(""))
    const fitted = packPath(spans.map((piece) => fitPath(piece, drawn ?? { x: 0, y: 0, w: 0, h: 0 })).join(""))
    const d = fitted[0]
    if (drawn === undefined || d === undefined) return []
    const rest = fitted.slice(1)
    const bw = drawn.w * vw * scale
    const bh = drawn.h * vh * scale
    const x = (origin[0] + vx + drawn.x * vw) * scale
    const y = (origin[1] + vy + drawn.y * vh) * scale
    return [
      drawBlock({
        type: "shape",
        name: index === 0 ? name : `${name} ${String(index + 1)}`,
        props: {
          geometry: {
            kind: "path",
            d,
            ...(rest.length === 0 ? {} : { more: rest }),
            ...(path[2] === 1 ? { fillRule: "evenodd" as const } : {}),
          },
          box: placed(x, y, bw, bh, flip, span),
          absolute: true,
          fills: [{ kind: "solid" as const, color: paint(path[0], look) }],
        },
      }),
    ]
  })
}

function taken(field: string, table: Parts, name: string) {
  const part = table[name]
  if (part === undefined) throw new BlockPropertyError(field, `peep: ${name} is not a ${field}`)
  return part
}

function shifted(origin: Spot, extra: Spot): Spot {
  return [origin[0] + extra[0], origin[1] + extra[1]]
}

function worn(
  name: string,
  field: string,
  table: Parts,
  picked: string,
  origin: Spot,
  scale: number,
  flip: boolean,
  span: number,
  look: PeepLook,
) {
  if (picked === "none") return []
  return shapesOf(name, taken(field, table, picked), origin, scale, flip, span, look)
}

function contentOf(look: PeepLook, pose: Pose, frame: Frame): Extent {
  const head = frame.head
  const worn = (field: "hair" | "face" | "beard" | "accessory", picked: string, origin: Spot) =>
    picked === "none" ? undefined : partExtent(taken(field, art[field], picked), origin)
  const bounds = unionExtent(
    [
      partExtent(pose, frame.pose),
      worn("hair", look.hair, head),
      worn("face", look.face, shifted(head, art.anchors.face)),
      worn("beard", look.beard, shifted(head, art.anchors.beard)),
      worn("accessory", look.accessory, shifted(head, art.anchors.accessory)),
    ].flatMap((extent) => (extent === undefined ? [] : [extent])),
  )
  return bounds ?? { x: 0, y: 0, w: frame.canvas[0], h: frame.canvas[1] }
}

export function drawPeep(look: PeepLook, w: number, h: number): LayoutFrame {
  const pose = art.pose[look.pose]
  if (pose === undefined) throw new BlockPropertyError("pose", `peep: ${look.pose} is not a pose`)
  const frame = art.anchors[pose.kind]
  const bounds = contentOf(look, pose, frame)
  const scale = Math.min(w / bounds.w, h / bounds.h)
  const dw = bounds.w * scale
  const dh = bounds.h * scale
  const flip = look.flip === "yes"
  const ox = (w - dw) / 2
  const oy = pose.kind === "bust" ? (h - dh) / 2 : h - dh
  const head = frame.head
  const moved = (origin: Spot): Spot => [origin[0] - bounds.x, origin[1] - bounds.y]
  const person = columnFrame(
    "Peep",
    {
      box: { ...originBox(dw, dh), x: ox, y: oy },
      sizing: { w: "fixed", h: "fixed" },
      absolute: true,
      clip: true,
    },
    [
      ...shapesOf("Body", pose, moved(frame.pose), scale, flip, dw, look),
      ...worn("Head", "hair", art.hair, look.hair, moved(head), scale, flip, dw, look),
      ...worn("Face", "face", art.face, look.face, moved(shifted(head, art.anchors.face)), scale, flip, dw, look),
      ...worn("Beard", "beard", art.beard, look.beard, moved(shifted(head, art.anchors.beard)), scale, flip, dw, look),
      ...worn(
        "Accessory",
        "accessory",
        art.accessory,
        look.accessory,
        moved(shifted(head, art.anchors.accessory)),
        scale,
        flip,
        dw,
        look,
      ),
    ],
  )
  return columnFrame("Peep block", { box: originBox(w, h), sizing: { w: "fixed", h: "fixed" } }, [drawBlock(person)])
}
