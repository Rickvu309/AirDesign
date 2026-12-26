import {
  BufferGeometry,
  type CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  RepeatWrapping,
  RGBAFormat,
} from "three"
import { look, type Shader, swapped } from "../light/look.js"
import { shade, textureOf } from "../photo/skins.js"
import { circle } from "../pose/numbers.js"
import { seeded } from "../pose/noise.js"
import { stepsAlong, type Strand } from "./strands.js"

const around = { seen: 9, cast: 5 }
const castSteps = 3
const hairs = { along: 1.57, before: -9 }
const fluff = { side: 256, many: 900 }

const strandParts = `uniform sampler2D line;
uniform float spin;
uniform int last;
vec3 along, side, out_, middle;
float reached;
void strandAt(int step_, int strand) {
  vec4 here = texelFetch(line, ivec2(step_, strand), 0);
  middle = here.xyz;
  reached = here.w;
  vec3 next = texelFetch(line, ivec2(min(step_ + 1, last), strand), 0).xyz;
  vec3 past = texelFetch(line, ivec2(max(step_ - 1, 0), strand), 0).xyz;
  along = normalize(next - past);
  side = normalize(cross(vec3(0., 0., 1.), along));
  out_ = normalize(cross(along, side));
}`

const tubeParts = `attribute vec3 strand;
${strandParts}`
const tube = `strandAt(int(position.x), int(strand.x));
  float plies = (position.y - reached / strand.y * .31 * strand.z + spin) * 1.5;
  float ply = abs(cos(plies));
  vec3 around_ = side * cos(position.y) + out_ * sin(position.y);`
const placed = "vec3 transformed = middle + around_ * strand.y * (.66 + .4 * ply);"

const hairParts = `attribute vec3 hair;
attribute vec4 grows;
${strandParts}`
const hair = `strandAt(int(hair.x), int(hair.y));
  vec3 root = side * cos(grows.x) + out_ * sin(grows.x);
  vec3 way = normalize(root * .6 + along * grows.y + side * grows.z);
  vec3 flat_ = normalize(cross(way, root));
  vec3 objectNormal = normalize(root + way * .2);`
const hairPlaced = `vec3 transformed = middle + root * grows.w * .9 + way * position.y * hair.z
    + root * .22 * position.y * position.y * hair.z + flat_ * position.x * .008 * (1. - .6 * position.y);`

function fibres(): CanvasTexture<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(fluff.side, fluff.side)
  const pen = canvas.getContext("2d")!
  const random = seeded(5)
  pen.fillStyle = "rgb(136, 136, 136)"
  pen.fillRect(0, 0, fluff.side, fluff.side)
  for (let at = 0; at < fluff.many; at++) {
    const y = random() * fluff.side * 2 - fluff.side / 2
    const x = random() * fluff.side
    const grey = Math.floor(60 + 190 * random())
    pen.strokeStyle = `rgba(${grey}, ${grey}, ${grey}, 0.5)`
    pen.lineWidth = 0.6 + 1.4 * random()
    pen.beginPath()
    pen.moveTo(x, y)
    pen.lineTo(x + 34 + 30 * random(), y + 50 + 40 * random())
    pen.stroke()
  }
  const texture = textureOf(canvas, false)
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

function tubes(strands: readonly Strand[], inks: readonly Color[], each: number, sides: number) {
  const rings = Math.floor(stepsAlong(strands[0]!) / each)
  const places: number[] = []
  const faces: number[] = []
  for (let ring = 0; ring <= rings; ring++)
    for (let at = 0; at <= sides; at++) {
      places.push(ring * each, (at / sides) * circle, 0)
      const corner = ring * (sides + 1) + at
      const over = corner + sides + 1
      if (ring < rings && at < sides) faces.push(corner, corner + 1, over, corner + 1, over + 1, over)
    }
  const form = new InstancedBufferGeometry()
  form.setAttribute("position", new Float32BufferAttribute(places, 3))
  form.setAttribute("normal", new Float32BufferAttribute(new Float32Array(places.length), 3))
  form.setAttribute("uv", new Float32BufferAttribute(new Float32Array((places.length / 3) * 2), 2))
  form.setIndex(faces)
  form.instanceCount = strands.length
  const own = strands.flatMap(({ wide, twist }, at) => [at, wide, twist])
  form.setAttribute("strand", new InstancedBufferAttribute(Float32Array.from(own), 3))
  form.setAttribute("color", new InstancedBufferAttribute(Float32Array.from(inks.flatMap((ink) => ink.toArray())), 3))
  return form
}

function hairsOn(strands: readonly Strand[], inks: readonly Color[], seed: number) {
  const random = seeded(seed + 101)
  const steps = stepsAlong(strands[0]!)
  const each = Math.round(steps * hairs.along)
  const [roots, grows, colors]: [number[], number[], number[]] = [[], [], []]
  for (const [at, { z, wide }] of strands.entries()) {
    if (z <= hairs.before) continue
    const ink = inks[at]!.toArray()
    for (let one = 0; one < each; one++) {
      roots.push(Math.floor(random() * steps), at, wide * (0.5 + 1.1 * random()))
      grows.push(random() * circle, random() < 0.5 ? 1 : -1, random() - 0.5, wide)
      colors.push(...ink)
    }
  }
  const blade = [-1, 0, 0, 1, 0, 0, -0.7, 0.5, 0, 0.7, 0.5, 0, 0, 1, 0]
  const form = new InstancedBufferGeometry()
  form.setAttribute("position", new Float32BufferAttribute(blade, 3))
  form.setAttribute("normal", new Float32BufferAttribute(new Float32Array(blade.length), 3))
  form.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4])
  form.instanceCount = roots.length / 3
  form.setAttribute("hair", new InstancedBufferAttribute(Float32Array.from(roots), 3))
  form.setAttribute("grows", new InstancedBufferAttribute(Float32Array.from(grows), 4))
  form.setAttribute("color", new InstancedBufferAttribute(Float32Array.from(colors), 3))
  return form
}

export type Yarn = {
  readonly thing: Group
  readonly show: (spin: number) => void
  readonly free: () => void
}

export function yarnOf(strands: readonly Strand[], line: Float32Array, colors: readonly string[], seed: number): Yarn {
  const inks = strands.map(({ ink, shade: dark }) => new Color(colors[ink]).multiplyScalar(dark))
  const steps = stepsAlong(strands[0]!)
  const ways = new DataTexture(line as Float32Array<ArrayBuffer>, steps + 1, strands.length, RGBAFormat, FloatType)
  ways.minFilter = ways.magFilter = NearestFilter
  const spin = { value: 0 }
  const uniforms = { line: { value: ways }, spin, last: { value: steps } }
  const common = "#include <common>"
  const bent = (shader: Shader) => {
    Object.assign(shader.uniforms, uniforms)
    const opened = swapped(shader.vertexShader, common, `${common}\n${tubeParts}`)
    shader.vertexShader = swapped(opened, "#include <begin_vertex>", placed)
  }
  const nap = fibres()
  const wool = look({
    key: "thread",
    roughness: 0.85,
    specularIntensity: 0.2,
    vertexColors: true,
    bumpMap: nap,
    bumpScale: 2.2,
    leak: 0.2,
    extend(shader) {
      bent(shader)
      const turned = swapped(
        shader.vertexShader,
        "#include <uv_vertex>",
        `${tube}\nvBumpMapUv = vec2(position.y / 3.14159, reached / (strand.y * 5.));`,
      )
      const faced = swapped(
        turned,
        "#include <beginnormal_vertex>",
        `vec3 objectNormal = around_;
        vPlies = plies;
        vTurn = normalMatrix * (out_ * cos(position.y) - side * sin(position.y));`,
      )
      shader.vertexShader = `varying float vPlies;\nvarying vec3 vTurn;\n${faced}`
      const inked = swapped(
        shader.fragmentShader,
        "#include <color_fragment>",
        `#include <color_fragment>
        diffuseColor.rgb *= .2 + .8 * smoothstep(0., .95, abs(cos(vPlies)));`,
      )
      const carved = swapped(
        inked,
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        normal = normalize(normal + sign(cos(vPlies)) * sin(vPlies) * .85 * normalize(vTurn));`,
      )
      shader.fragmentShader = `varying float vPlies;\nvarying vec3 vTurn;\n${carved}`
    },
  })
  const fuzz = look({
    key: "thread-hair",
    roughness: 0.7,
    specularIntensity: 0.3,
    vertexColors: true,
    side: DoubleSide,
    leak: 0.4,
    through: new Color().setScalar(0.4),
    extend(shader) {
      Object.assign(shader.uniforms, uniforms)
      const opened = swapped(shader.vertexShader, common, `${common}\n${hairParts}`)
      const grown = swapped(opened, "#include <beginnormal_vertex>", hair)
      shader.vertexShader = swapped(grown, "#include <begin_vertex>", hairPlaced)
    },
  })
  const plainly = (shader: Shader) => {
    bent(shader)
    shader.vertexShader = swapped(shader.vertexShader, "vec3 transformed", `${tube}\n  vec3 transformed`)
  }
  const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  unseen.shadowSide = DoubleSide
  unseen.onBeforeCompile = plainly
  unseen.customProgramCacheKey = () => "film:thread-unseen"
  const cast = shade(plainly, "thread-shade")

  const thing = new Group()
  const add = (form: BufferGeometry, material: Mesh["material"]) => {
    const mesh = new Mesh(form, material)
    mesh.frustumCulled = false
    thing.add(mesh)
    return mesh
  }
  const seen = [add(tubes(strands, inks, 1, around.seen), wool), add(hairsOn(strands, inks, seed), fuzz)]
  for (const mesh of seen) mesh.receiveShadow = true
  const casting = add(tubes(strands, inks, castSteps, around.cast), unseen)
  casting.customDepthMaterial = cast
  casting.castShadow = true
  return {
    thing,
    show(turned) {
      spin.value = turned
      ways.needsUpdate = true
    },
    free() {
      for (const mesh of [...seen, casting]) mesh.geometry.dispose()
      for (const held of [ways, nap, wool, fuzz, unseen, cast]) held.dispose()
    },
  }
}
