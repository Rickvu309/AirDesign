import { Box3, BufferGeometry, Float32BufferAttribute, Vector3 } from "three"
import type { Material } from "../film.js"
import { look, type Shader, swapped } from "../light/look.js"
import { framed } from "./picture.js"
import { shade, slabs, textureOf } from "./skins.js"
import type { Solid } from "./solid.js"
import { type Sources, wholeOf } from "./sources.js"

const steps = [24, 12, 6, 6, 3]
const paperThick = 0.008
const blank = 0.004

const curl = `float bowed = fract(sin(float(gl_InstanceID) * 12.9898 + 4.1) * 43758.5453);
  float angled = fract(sin(float(gl_InstanceID) * 78.233 + 1.7) * 24634.6345) * 6.2832;
  vec2 along = vec2(cos(angled), sin(angled));
  float reach = dot(position.xy, along);
  float bow = mix(0.006, 0.05, bowed * bowed);`

function curled(shader: Shader) {
  slabs(shader)
  shader.vertexShader = swapped(
    shader.vertexShader,
    "#include <begin_vertex>",
    `#include <begin_vertex>\n{ ${curl}\n transformed.z += bow * reach * reach; }`,
  )
}

function bent(shader: Shader) {
  curled(shader)
  shader.vertexShader = swapped(
    shader.vertexShader,
    "#include <beginnormal_vertex>",
    `#include <beginnormal_vertex>\n{ ${curl}\n objectNormal.xy -= 2.0 * bow * reach * along * objectNormal.z; }`,
  )
}

export function paperMesh(width: number, height: number, step: number): BufferGeometry {
  const places: number[] = []
  const normals: number[] = []
  const colours: number[] = []
  const faces: number[] = []
  const thick = paperThick / 2
  for (const side of [1, -1]) {
    const first = places.length / 3
    for (let row = 0; row <= step; row++)
      for (let column = 0; column <= step; column++) {
        const [x, y] = [column / step, row / step]
        places.push((x - 0.5) * width, (0.5 - y) * height, side * thick)
        normals.push(0, 0, side)
        colours.push(...(side > 0 ? [x, 1 - y] : [blank, blank]))
        if (row === step || column === step) continue
        const at = first + row * (step + 1) + column
        const below = at + step + 1
        if (side > 0) faces.push(at, below, at + 1, at + 1, below, below + 1)
        else faces.push(at, at + 1, below, below, at + 1, below + 1)
      }
  }
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const first = places.length / 3
    for (let at = 0; at <= step; at++) {
      const along = at / step - 0.5
      for (const side of [1, -1]) {
        places.push(x === 0 ? -along * y * width : (x * width) / 2, y === 0 ? along * x * height : (y * height) / 2)
        places.push(side * thick)
        normals.push(x, y, 0)
        colours.push(blank, blank)
      }
      if (at === step) continue
      const edge = first + at * 2
      faces.push(edge, edge + 1, edge + 2, edge + 2, edge + 1, edge + 3)
    }
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute("position", new Float32BufferAttribute(places, 3))
  mesh.setAttribute("normal", new Float32BufferAttribute(normals, 3))
  mesh.setAttribute("uv", new Float32BufferAttribute(colours, 2))
  mesh.setIndex(faces)
  return mesh
}

export async function printedOf(material: Material, sources: Sources): Promise<Solid> {
  const image = await wholeOf(material, sources)
  const { canvas, paint } = framed(image)
  image.close()
  const map = textureOf(canvas)
  const scale = 2 / Math.max(canvas.width, canvas.height)
  const [width, height] = [canvas.width * scale, canvas.height * scale]
  const skin = look({
    key: "paper",
    map,
    roughness: 0.46,
    clearcoat: 0.22,
    clearcoatRoughness: 0.28,
    extend: bent,
  })
  const shadow = shade(curled, "paper-shade")
  const meshes = steps.map((step) => paperMesh(width, height, step))
  return {
    skin,
    shade: shadow,
    flesh: null,
    card: null,
    meshes,
    sheet: true,
    world: null,
    screen: { texture: map, paint },
    fit: Math.min(1, 1.25 / height),
    tall: height / width,
    foot: -height / 2,
    top: height / 2,
    box: new Box3(new Vector3(-width / 2, -height / 2, -0.02), new Vector3(width / 2, height / 2, 0.04)),
    free() {
      for (const held of [skin, shadow, map, ...meshes]) held.dispose()
    },
  }
}
