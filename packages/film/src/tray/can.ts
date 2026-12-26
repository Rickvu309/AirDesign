import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  RepeatWrapping,
  Shape,
  Vector2,
} from "three"
import type { Material } from "../film.js"
import { look, swapped } from "../light/look.js"
import { shade, slabs, textureOf } from "../photo/skins.js"
import type { Solid } from "../photo/solid.js"
import { blankPaper } from "../photo/picture.js"
import { type Sources, wholeOf } from "../photo/sources.js"
import { circle, mix } from "../pose/numbers.js"

const around = 1.85
const widest = 4
const usualWide = 3.3
const finest = 2048
const details = [160, 96, 64, 40, 28, 20]

type Point = readonly [out: number, up: number]

function bend([x, y]: Point, wide: number, high: number, from: number, to: number, parts: number): Point[] {
  return Array.from({ length: parts + 1 }, (_, at) => {
    const angle = mix(from, to, at / parts)
    return [x + wide * Math.cos(angle), y + high * Math.sin(angle)] as const
  })
}

function wallOf(wide: number, high: number): Point[] {
  const shoulder = bend([wide - 0.55, high - 1.95], 0.55, 0.62, 0, 0.92, 9)
  const [x, y] = shoulder.at(-1)!
  return [
    ...bend([wide - 0.92, 0.16], 0.16, 0.16, -Math.PI / 2, -0.35, 5),
    [wide - 0.44, 0.62],
    ...bend([wide - 0.5, 1.22], 0.5, 0.5, -0.75, 0, 7),
    ...shoulder,
    ...[1, 2, 3, 4, 5, 6, 7].map((at): Point => {
      const share = at / 7
      return [mix(x, wide - 0.63, share) - 0.05 * Math.sin(share * Math.PI), mix(y, high - 0.42, share)]
    }),
  ]
}

const rim: readonly Point[] = [
  [-0.64, -0.46],
  [-0.58, -0.42],
  [-0.54, -0.34],
  [-0.54, -0.1],
  [-0.58, -0.02],
  [-0.66, 0],
  [-0.73, -0.03],
  [-0.77, -0.12],
  [-0.83, -0.55],
  [-0.9, -0.68],
  [-0.98, -0.69],
  [-1.05, -0.62],
  [-1.1, -0.5],
  [-1.18, -0.45],
]

function turnedFrom(points: readonly Point[], parts: number): BufferGeometry {
  return new LatheGeometry(
    points.map(([x, y]) => new Vector2(Math.max(0, x), y)),
    parts,
  )
}

function pull(high: number, parts: number): BufferGeometry {
  const ring = new Shape().absellipse(0, 0, 0.8, 1.25, 0, circle, false, 0) as Shape
  ring.holes.push(new Path().absellipse(0, 0.52, 0.45, 0.42, 0, circle, true, 0) as Path)
  const tab = new ExtrudeGeometry(ring, {
    depth: 0.04,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: Math.max(5, Math.round(parts / 8)),
  })
  return tab
    .rotateX(-Math.PI / 2)
    .rotateY(-0.35)
    .translate(0, high - 0.34, 0)
}

function along(points: readonly Point[]): number[] {
  const far = [0]
  for (let at = 1; at < points.length; at++) {
    const [[x, y], [a, b]] = [points[at]!, points[at - 1]!]
    far.push(far[at - 1]! + Math.hypot(x - a, y - b))
  }
  return far.map((each) => each / far.at(-1)!)
}

function canOf(wide: number, high: number, scale: number, parts: number): BufferGeometry {
  const points = wallOf(wide, high)
  const wall = turnedFrom(points, parts)
  const ups = along(points)
  const on = wall.getAttribute("uv")
  for (let at = 0; at < on.count; at++) on.setY(at, ups[at % points.length]!)
  const lid = turnedFrom([...rim.map(([x, y]): Point => [wide + x, high + y]), [0, high - 0.45]], parts)
  const pieces = [wall, lid, pull(high, parts)].map((piece) => {
    if (piece.index === null) return piece
    const loose = piece.toNonIndexed()
    piece.dispose()
    return loose
  })
  const all = new BufferGeometry()
  for (const [name, size] of [
    ["position", 3],
    ["normal", 3],
    ["uv", 2],
  ] as const) {
    const values = pieces.flatMap((piece) => Array.from(piece.getAttribute(name).array))
    all.setAttribute(name, new BufferAttribute(Float32Array.from(values), size))
  }
  const [walls] = pieces.map((piece) => piece.getAttribute("position").count)
  const bare = Float32Array.from({ length: all.getAttribute("position").count }, (_, at) => (at < walls! ? 0 : 1))
  all.setAttribute("bare", new BufferAttribute(bare, 1))
  for (const piece of pieces) piece.dispose()
  return all.translate(0, -high / 2, 0).scale(scale, scale, scale)
}

export async function canFrom(material: Material, sources: Sources): Promise<Solid> {
  const label = await wholeOf(material, sources)
  const small = Math.min(1, finest / Math.max(label.width, label.height))
  const [across, down] = [label.width * small, label.height * small].map(Math.round) as [number, number]
  const picture = new OffscreenCanvas(across, Math.max(down, Math.round(across / widest)))
  const pen = picture.getContext("2d")!
  pen.imageSmoothingQuality = "high"
  pen.fillStyle = blankPaper
  pen.fillRect(0, 0, picture.width, picture.height)
  pen.drawImage(label, 0, (picture.height - down) / 2, across, down)
  label.close()
  const shape = picture.width / picture.height
  const fronts = Math.max(1, Math.round(around / shape))
  const tall = (circle * usualWide) / (shape * fronts)
  const high = tall + 0.35
  const map = textureOf(picture)
  map.wrapS = RepeatWrapping
  map.repeat.set(fronts, 1)
  map.offset.set(0.5, 0)
  const scale = 2 / Math.max(high, 2 * usualWide)
  const meshes = details.map((parts) => canOf(usualWide, high, scale, parts))
  const skin = look({
    key: "can",
    map,
    roughness: 0.34,
    specularIntensity: 0.6,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    leak: 0.25,
    extend(shader) {
      shader.uniforms.metal = { value: new Color(0.74, 0.75, 0.76) }
      shader.vertexShader = `attribute float bare;\nvarying float vBare;\n${shader.vertexShader}`
      slabs(shader)
      shader.vertexShader = swapped(
        shader.vertexShader,
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvBare = bare;",
      )
      const coloured = swapped(
        shader.fragmentShader,
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, metal, vBare);",
      )
      shader.fragmentShader = `uniform vec3 metal;\nvarying float vBare;\n${swapped(
        coloured,
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 1., vBare);",
      )}`
    },
  })
  const surface = { skin, shade: shade(slabs, "round-shade") }
  const box = new Box3().setFromBufferAttribute(meshes[0]!.getAttribute("position") as BufferAttribute)
  return {
    ...surface,
    meshes,
    flesh: null,
    card: null,
    sheet: false,
    world: null,
    screen: null,
    form: "turned",
    reach: 180,
    fit: 1.25 / (box.max.y - box.min.y),
    tall: high / (2 * usualWide),
    foot: box.min.y,
    top: box.max.y,
    box,
    free() {
      for (const held of [map, surface.skin, surface.shade, ...meshes]) held.dispose()
    },
  }
}
