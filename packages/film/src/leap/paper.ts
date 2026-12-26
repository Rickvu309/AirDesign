import { Box3, BufferAttribute, Color, Euler, type IUniform, Mesh, Object3D, Vector3 } from "three"
import { look, type Shader, swapped } from "../light/look.js"
import type { Moment } from "../light/show.js"
import { blankPaper } from "../photo/picture.js"
import { paperMesh } from "../photo/print.js"
import { shade, textureOf } from "../photo/skins.js"
import { mix } from "../pose/numbers.js"
import type { Lying } from "../stage/act.js"
import type { Paper } from "./beats.js"
import type { Standing } from "./standing.js"

const steps = 72
const margin = 0.06
const longest = 2400
const finest = 1500
const curl = { turn: 0.5, rise: 0.11, flat: 0.45, corners: [0.09, 0.02, 0.03, 0.12] } as const
const flatOut = 0.002
const lying = 0.0022
const white = 0.66

type Sheet = { readonly width: number; readonly height: number; readonly unit: number }
type Drawing = { readonly photo: ImageBitmap; readonly cut: ImageBitmap; readonly print: Standing["print"] }

export function sheetOf({ width, height }: Standing["print"], unit: number): Sheet {
  return { width: width * unit + 2 * margin, height: height * unit + 2 * margin, unit }
}

function drawn({ photo, print }: Drawing, { width, height, unit }: Sheet) {
  const scale = Math.min(finest, longest / Math.max(width, height))
  const canvas = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale))
  const pen = canvas.getContext("2d")!
  pen.imageSmoothingQuality = "high"
  pen.fillStyle = blankPaper
  pen.fillRect(0, 0, canvas.width, canvas.height)
  const rim = margin * scale
  const zoom = unit * scale
  pen.beginPath()
  pen.rect(rim, rim, canvas.width - 2 * rim, canvas.height - 2 * rim)
  pen.clip()
  const put = (into: OffscreenCanvasRenderingContext2D, image: ImageBitmap, x = 0, y = 0) => {
    into.drawImage(image, rim - print.x * zoom + x, rim - print.y * zoom + y, zoom, (zoom * photo.height) / photo.width)
  }
  put(pen, photo)
  return { canvas, pen, put }
}

function holeOf(drawing: Drawing, sheet: Sheet): OffscreenCanvas {
  const { canvas, pen, put } = drawn(drawing, sheet)
  const reach = Math.max(1.5, canvas.width / 700)
  pen.clearRect(0, 0, canvas.width, canvas.height)
  for (let round = 0; round < 2; round++)
    for (let way = 0; way < 12; way++) {
      const angle = (way * Math.PI) / 6
      put(pen, drawing.cut, Math.cos(angle) * reach, Math.sin(angle) * reach)
    }
  return canvas
}

type Field = (x: number, y: number) => number

function curlOf({ width, height }: Sheet): Field {
  const [a, b] = [Math.cos(curl.turn), Math.sin(curl.turn)]
  const far = (a * width + b * height) / 2
  return (x, y) => {
    const along = x * a - y * b
    const bow = Math.max(0, Math.abs(along) / far - curl.flat) / (1 - curl.flat)
    const corners = curl.corners.map((lift, corner) => {
      const near = ((corner % 2 === 1 ? 1 : -1) * x) / (width / 2) - ((corner > 1 ? 1 : -1) * y) / (height / 2)
      return lift * (Math.max(0, near - 0.9) / 1.1) ** 2
    })
    return lying + curl.rise * bow * bow * (along > 0 ? 1 : 0.7) + corners.reduce((sum, lift) => sum + lift, 0)
  }
}

function pullOf({ cut, photo, print }: Drawing, { width, height, unit }: Sheet): Field {
  const size = steps + 1
  const canvas = new OffscreenCanvas(size, size)
  const pen = canvas.getContext("2d", { willReadFrequently: true })!
  const [across, down] = [(size * unit) / width, (size * unit) / height]
  const [left, top] = [(margin * size) / width - print.x * across, (margin * size) / height - print.y * down]
  pen.drawImage(cut, left, top, across, (down * photo.height) / photo.width)
  const { data } = pen.getImageData(0, 0, size, size)
  let near = Float32Array.from({ length: size * size }, (_, at) => data[at * 4 + 3]! / 255)
  const reach = 7
  const weights = Array.from({ length: reach * 2 + 1 }, (_, at) => Math.exp(-(((at - reach) / 3.3) ** 2) / 2))
  const all = weights.reduce((sum, weight) => sum + weight, 0)
  for (const step of [1, size])
    near = near.map((_, at) => {
      const place = Math.floor(at / step) % size
      return (
        weights.reduce((sum, weight, index) => {
          const next = place + index - reach
          return next < 0 || next >= size ? sum : sum + weight * near[at + (next - place) * step]!
        }, 0) / all
      )
    })
  return (x, y) => {
    const column = Math.round(Math.min(1, Math.max(0, x / width + 0.5)) * steps)
    const row = Math.round(Math.min(1, Math.max(0, 0.5 - y / height)) * steps)
    return Math.min(1, near[row * size + column]! * 1.5)
  }
}

const sloped = (field: Field, x: number, y: number, reach: number): readonly [number, number, number] => [
  field(x, y),
  (field(x + reach, y) - field(x - reach, y)) / (2 * reach),
  (field(x, y + reach) - field(x, y - reach)) / (2 * reach),
]

const raised = `float lying = 1.0 - pulled.x * pulled.x * (3.0 - 2.0 * pulled.x);
  float swell = pulled.x * .94 + .03;
  float far = length(position.xy);
  float lifted = mix(${flatOut}, bed.x, lying) + pull * .36 * swell * (1.0 - swell) + jolt * max(0.0, far / 9.0 - .08);`
const leaning = `float steep = (${flatOut} - bed.x) * 6.0 * pulled.x * (1.0 - pulled.x) + pull * .3384 * (1.0 - 2.0 * swell);
  vec2 slope = bed.yz * lying + pulled.yz * steep + (far > .72 ? jolt * position.xy / far / 9.0 : vec2(0.0));`
const parts = "attribute vec3 bed, pulled;\nuniform float pull, jolt;\n"

type Pulls = { readonly pull: IUniform<number>; readonly jolt: IUniform<number>; readonly gone: IUniform<number> }

const lifting = (pulls: Pulls) => (shader: Shader) => {
  Object.assign(shader.uniforms, pulls)
  shader.vertexShader =
    parts +
    swapped(
      shader.vertexShader,
      "#include <begin_vertex>",
      `#include <begin_vertex>\n{ ${raised}\n transformed.z += lifted; }`,
    )
}

export type LeapPaper = {
  readonly thing: Object3D
  readonly lying: Lying
  readonly lay: (turn: number, beside: number, hole: string) => void
  readonly pose: (paper: Paper, moment: Moment) => void
  readonly free: () => void
}

export function paperOf(drawing: Drawing, sheet: Sheet): LeapPaper {
  const geometry = paperMesh(sheet.width, sheet.height, steps)
  const places = geometry.getAttribute("position")
  const [bed, pulled] = [curlOf(sheet), pullOf(drawing, sheet)]
  const step = Math.max(sheet.width, sheet.height) / steps
  for (const [name, field] of [
    ["bed", bed],
    ["pulled", pulled],
  ] as const) {
    const values = new Float32Array(places.count * 3)
    for (let at = 0; at < places.count; at++) values.set(sloped(field, places.getX(at), places.getY(at), step), at * 3)
    geometry.setAttribute(name, new BufferAttribute(values, 3))
  }
  const pulls: Pulls = { pull: { value: 0 }, jolt: { value: 0 }, gone: { value: 0 } }
  const whole = textureOf(drawn(drawing, sheet).canvas)
  const missing = textureOf(holeOf(drawing, sheet))
  const paint = { value: new Color(blankPaper) }
  const lift = lifting(pulls)
  const skin = look({
    key: "leap-paper",
    map: whole,
    color: new Color().setScalar(white),
    roughness: 0.7,
    specularIntensity: 0.4,
    extend(shader) {
      lift(shader)
      Object.assign(shader.uniforms, { hole: { value: missing }, paint })
      shader.vertexShader = swapped(
        shader.vertexShader,
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>\n{ ${raised}\n${leaning}\n objectNormal.xy -= slope * objectNormal.z; }`,
      )
      shader.fragmentShader = `uniform sampler2D hole;\nuniform vec3 paint;\nuniform float gone;\n${swapped(
        shader.fragmentShader,
        "#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, paint * diffuse, gone * texture2D(hole, vMapUv).a);",
      )}`
    },
  })
  const shadow = shade(lift, "leap-paper-shade")
  const mesh = new Mesh(geometry, skin)
  mesh.customDepthMaterial = shadow
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  const thing = new Object3D()
  thing.add(mesh)
  const ends = new Map<string, Paper>()
  let off = 0
  const [across, down] = [sheet.width / 2, sheet.height / 2]

  function show({ pull, jolt, away, gone }: Paper) {
    pulls.pull.value = pull
    pulls.jolt.value = jolt
    pulls.gone.value = gone ? 1 : 0
    thing.position.set(-away * off, away * 0.05, 0)
    thing.rotation.z = Math.atan(away * 0.12)
  }

  return {
    thing,
    lying: { mesh, box: new Box3(new Vector3(-across, -down, -0.02), new Vector3(across, down, 0.12)) },
    lay(turn, beside, hole) {
      paint.value.set(hole)
      mesh.quaternion.setFromEuler(new Euler(-Math.PI / 2, 0, -turn))
      off = beside
      ends.clear()
    },
    pose(paper, moment) {
      if (moment.when !== "between") {
        ends.set(moment.when, paper)
        return show(paper)
      }
      const [open, close] = [ends.get("open") ?? paper, ends.get("close") ?? paper]
      const value = (key: "pull" | "jolt" | "away") => mix(open[key], close[key], moment.share)
      const { gone } = moment.share < 0.5 ? open : close
      show({ pull: value("pull"), jolt: value("jolt"), away: value("away"), gone })
    },
    free() {
      for (const held of [geometry, skin, shadow, whole, missing]) held.dispose()
    },
  }
}
