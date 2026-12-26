import { type BufferGeometry, Color, DoubleSide, Group, type Matrix4, Matrix4 as Place, PlaneGeometry } from "three"
import type { Material } from "../film.js"
import { look } from "../light/look.js"
import type { Moment } from "../light/show.js"
import { pixelsIn } from "../photo/picture.js"
import { shade, slabs, textureOf } from "../photo/skins.js"
import { solidOf } from "../photo/solid.js"
import { type Sources, wholeOf } from "../photo/sources.js"
import { type Crowd, crowdOf } from "../stage/crowd.js"
import { clothOf, threads } from "./cloth.js"
import type { Room } from "./hang.js"
import { movingOf } from "./moving.js"
import { noise } from "../pose/noise.js"
import { type Pieces, piecesOf, type Rest } from "./pieces.js"
import type { Look } from "./plan.js"
import { ribbonsOf } from "./strands.js"
import { weaveOf } from "./weave.js"

const everywhere = 9
const read = 256
const sheetSide = 512
const bends = 2

type Shape = { readonly mesh: BufferGeometry; readonly far: BufferGeometry }
export type Kind = Pick<Crowd, "free"> & {
  readonly shapes: readonly Shape[]
  readonly crowd: (geometry: BufferGeometry, room: number) => Crowd
}

export type Burst = {
  readonly thing: Group
  readonly pose: (time: number, since: number, moment: Moment) => void
  readonly paint: (look: Look) => void
  readonly free: () => void
}

type Square = { readonly image: ImageBitmap; readonly tone: Color }

async function squareOf(image: ImageBitmap): Promise<Square> {
  const small = read / Math.max(image.width, image.height)
  const [width, height] = [Math.round(image.width * small), Math.round(image.height * small)]
  const { data } = pixelsIn(image, width, height)
  let [left, right, top, bottom, count] = [width, 0, height, 0, 0]
  const tone = [0, 0, 0]
  for (let at = 0; at < width * height; at++) {
    if (data[at * 4 + 3]! < 128) continue
    const [x, y] = [at % width, Math.floor(at / width)]
    ;[left, right] = [Math.min(left, x), Math.max(right, x)]
    ;[top, bottom] = [Math.min(top, y), Math.max(bottom, y)]
    count++
    for (const part of [0, 1, 2] as const) tone[part]! += data[at * 4 + part]!
  }
  if (count === 0) throw new Error("empty picture")
  const side = (Math.max(right - left, bottom - top) + 1) * 1.03
  const [x, y] = [(left + right + 1 - side) / 2, (top + bottom + 1 - side) / 2]
  const square = await createImageBitmap(
    image,
    ...([x, y, side, side].map((value) => Math.round(value / small)) as [number, number, number, number]),
    { resizeWidth: sheetSide, resizeHeight: sheetSide, resizeQuality: "high" },
  )
  image.close()
  const [r, g, b] = tone.map((sum) => Math.round(sum / count)) as [number, number, number]
  return { image: square, tone: new Color(`rgb(${String(r)}, ${String(g)}, ${String(b)})`) }
}

function sheet(seed: number, steps: number): BufferGeometry {
  const geometry = new PlaneGeometry(2, 2, steps, steps)
  const places = geometry.getAttribute("position")
  const roll = 0.3 + 0.7 * Math.abs(Math.sin(seed * 2.3))
  const cup = 0.16 + 0.2 * Math.abs(Math.cos(seed * 1.3))
  const [cos, sin] = [Math.cos(seed * 1.9), Math.sin(seed * 1.9)]
  for (let at = 0; at < places.count; at++) {
    const [x, y] = [places.getX(at), places.getY(at)]
    const [across, along] = [x * cos + y * sin, y * cos - x * sin]
    const far = Math.hypot(x, y)
    const bent = Math.sin(across * roll) / roll
    const wave = 0.12 * far * noise(x * 1.6 + seed * 7, y * 1.6, 3)
    const high = (1 - Math.cos(across * roll)) / roll + cup * far * far * 0.5 + wave
    places.setXYZ(at, bent * cos - along * sin, bent * sin + along * cos, high)
  }
  geometry.computeVertexNormals()
  return geometry
}

const cutOf = async (material: Material, sources: Sources) => {
  const { cut } = material.made ?? {}
  return squareOf(await (cut === undefined ? wholeOf(material, sources) : sources.image(cut)))
}

async function thinKind(material: Material, sources: Sources, index: number): Promise<Kind> {
  const { image, tone } = await cutOf(material, sources)
  const canvas = new OffscreenCanvas(sheetSide, sheetSide)
  canvas.getContext("2d")!.drawImage(image, 0, 0)
  image.close()
  const map = textureOf(canvas)
  const skin = look({
    key: "poster-thin",
    map,
    alphaTest: 0.5,
    side: DoubleSide,
    roughness: 0.5,
    specularIntensity: 0.45,
    sheen: 0.35,
    sheenRoughness: 0.5,
    sheenColor: tone.clone().lerp(new Color(1, 1, 1), 0.5),
    through: tone.clone().multiplyScalar(0.9),
    leak: 0.35,
    extend: slabs,
  })
  const shadow = shade(slabs, "poster-thin-shade")
  shadow.map = map
  shadow.alphaTest = 0.5
  const shapes = Array.from({ length: bends }, (_, bend) => {
    const seed = index * 3 + bend * 5 + 1
    return { mesh: sheet(seed, 26), far: sheet(seed, 10) }
  })
  return {
    shapes,
    crowd: (geometry, room) => crowdOf(geometry, skin, shadow, room),
    free() {
      for (const { mesh, far } of shapes) for (const each of [mesh, far]) each.dispose()
      for (const held of [skin, shadow, map]) held.dispose()
    },
  }
}

async function solidKind(material: Material, sources: Sources): Promise<Kind> {
  const { image } = await cutOf(material, sources)
  const alone: Material = { ...material, thick: 0.52, made: { cut: material.id } }
  const solid = await solidOf(alone, { ...sources, image: async () => image })
  return {
    shapes: [{ mesh: solid.meshes[1]!, far: solid.meshes[3]! }],
    crowd: (geometry, room) => crowdOf(geometry, solid.skin, solid.shade, room),
    free: solid.free,
  }
}

export const kindOf = async (material: Material, sources: Sources, thin: boolean, index: number): Promise<Kind> =>
  thin ? thinKind(material, sources, index) : solidKind(material, sources)

function crowdsOf(kinds: readonly Kind[], { all, near, pose }: Pieces): Burst {
  const shaped = kinds.flatMap(({ shapes, crowd }) => shapes.map((shape) => ({ ...shape, crowd })))
  const thing = new Group()
  const crowds = shaped.map(({ mesh, far, crowd }) => {
    const room = Math.ceil(all.length / shaped.length) + 1
    return { close: crowd(mesh, Math.min(near, room)), away: crowd(far, room) }
  })
  const each = crowds.flatMap(({ close, away }) => [close, away])
  for (const { mesh } of each) thing.add(mesh)
  const place = new Place()
  return {
    thing,
    pose(time, since, moment) {
      if (moment.when === "between") {
        for (const crowd of each) crowd.between(moment.share)
        return
      }
      for (const crowd of each) crowd.begin()
      pose(
        time,
        since,
        (at: Matrix4, index) => {
          const { close, away } = crowds[index % crowds.length]!
          const crowd = index < near ? close : away
          crowd.put(at, -everywhere, everywhere)
        },
        place,
      )
      for (const crowd of each) crowd.end(moment)
    },
    paint: () => undefined,
    free() {
      for (const crowd of each) crowd.free()
    },
  }
}

const timed = (time: number, since: number) => time + since

function satin(room: Room): Burst {
  const { places, pose } = clothOf(room)
  const [across, down] = [threads.long + 1, threads.wide + 1]
  const faces: number[] = []
  for (let row = 0; row < threads.wide; row++)
    for (let at = 0; at < threads.long; at++) {
      const here = row * across + at
      faces.push(here, here + across, here + 1, here + across, here + across + 1, here + 1)
    }
  const through = new Color()
  const moving = movingOf(
    { corners: across * down, faces, side: DoubleSide },
    {
      key: "poster-satin",
      roughness: 0.34,
      specularIntensity: 0.6,
      sheen: 0.08,
      sheenRoughness: 0.4,
      through,
      leak: 0.06,
    },
  )
  return {
    thing: new Group().add(moving.mesh),
    pose(time, since, moment) {
      moving.pose(moment, timed(time, since), () => {
        pose(time, since)
        return places
      })
    },
    paint({ thrown }) {
      const { material } = moving.mesh
      const ink = new Color(thrown[0])
      material.color.copy(ink).multiplyScalar(0.62)
      material.sheenColor.copy(ink).lerp(new Color(1, 1, 1), 0.35)
      through.copy(ink).multiplyScalar(0.1)
    },
    free: moving.free,
  }
}

function laces(room: Room): Burst {
  const { places, weave, faces, tips, strandAt, seams, pose } = ribbonsOf(room)
  const inks = new Float32Array(places.length)
  const bump = weaveOf()
  const moving = movingOf(
    { corners: places.length / 3, faces, uv: weave, inks, seams, side: DoubleSide },
    {
      key: "poster-laces",
      vertexColors: true,
      roughness: 0.86,
      specularIntensity: 0.22,
      sheen: 0.12,
      sheenRoughness: 0.5,
      bumpMap: bump,
      bumpScale: 2.2,
      through: new Color(0.4, 0.4, 0.4),
      leak: 0.3,
    },
  )
  return {
    thing: new Group().add(moving.mesh),
    pose(time, since, moment) {
      moving.pose(moment, timed(time, since), () => {
        pose(time, since)
        return places
      })
    },
    paint({ thrown }) {
      const colors = thrown.map((ink) => new Color(ink))
      const pale = colors.map((ink) => ink.clone().lerp(new Color(1, 1, 1), 0.35))
      for (const [corner, tip] of tips.entries())
        (tip === 1 ? pale : colors)[strandAt(corner) % colors.length]!.toArray(inks, corner * 3)
      moving.mesh.geometry.getAttribute("color").needsUpdate = true
    },
    free() {
      moving.free()
      bump.dispose()
    },
  }
}

export function burstOf(room: Room, kinds: readonly Kind[], rest: Rest | null): Burst {
  const { throws } = room.plan
  if (throws === "fabric") return satin(room)
  if (throws === "strands" || kinds.length === 0) return laces(room)
  return crowdsOf(kinds, piecesOf(room, rest))
}
